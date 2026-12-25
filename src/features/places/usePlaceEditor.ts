import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { useClients } from '../../clients/ClientProvider';
import { isApiError } from '../../clients/errors';
import { applyServerFieldErrors, hasFormFieldError } from '../../components/formErrors';
import { useUnsavedChangesGuard } from '../../components/useUnsavedChangesGuard';
import type { AdminPlace } from '../../domain/place';
import { placeKeys } from '../../lib/queryKeys';
import {
  PLACE_FIELD_MAP,
  makePlaceSchema,
  placeErrorMessage,
  toFormValues,
  toPlaceWrite,
  type PlaceFormValues,
} from './placeForm';
import { useCreatePlace, useUpdatePlace } from './queries';

/** 폼의 필드 이름. 이 밖의 필드 오류(예: expectedVersion)는 일반 오류로 보여준다. */
const FORM_FIELDS = Object.keys(toFormValues(null));

/**
 * 장소 등록·수정의 상태와 저장 흐름: 편집 기준, 폼, 저장, 409 충돌 뒤 최신 장소와의 비교·반영, 이탈 경고.
 * 화면(PlaceEditorPage)은 이 훅이 주는 값으로 섹션을 그리기만 한다.
 */
export function usePlaceEditor(initial: AdminPlace | null) {
  const navigate = useNavigate();
  const { places } = useClients();
  const queryClient = useQueryClient();
  /**
   * 편집 기준이 되는 장소. 편집을 시작할 때 고정하고, 저장에 성공했거나 충돌 후 최신 장소로 다시 맞출 때만 바꾼다.
   * 조회 캐시가 창 포커스 등으로 새 버전을 받아도 따라가지 않아야, 그 사이 다른 관리자의 변경을 409로 알아챈다.
   */
  const [original, setOriginal] = useState(initial);
  // 검증과 expectedVersion은 콜백에서 읽으므로 ref로도 둔다.
  const originalRef = useRef(original);
  originalRef.current = original;
  const replaceOriginal = (next: AdminPlace) => {
    setOriginal(next);
    originalRef.current = next;
  };

  const create = useCreatePlace();
  // 편집을 시작한(또는 충돌 후 다시 맞춘) 장소의 버전을 expectedVersion으로 보낸다.
  const update = useUpdatePlace(original?.place.id ?? '', () => originalRef.current?.version ?? '');
  const mutation = original ? update : create;
  /** 409 이후 다시 읽은 최신 장소와, 편집을 시작했던 값 */
  const [conflict, setConflict] = useState<{ latest: AdminPlace; base: PlaceFormValues } | null>(null);
  const resolver: Resolver<PlaceFormValues> = (values, context, options) =>
    zodResolver(makePlaceSchema(originalRef.current))(values, context, options);

  const form = useForm<PlaceFormValues>({ resolver, defaultValues: toFormValues(original) });
  const guard = useUnsavedChangesGuard(form.formState.isDirty && !mutation.isPending);

  const onSubmit = form.handleSubmit((formValues) => {
    const write = toPlaceWrite(formValues, original);
    if (original && Object.keys(write).length === 0) {
      notifications.show({ message: '바뀐 내용이 없습니다.' });
      return;
    }
    mutation.mutate(write, {
      onSuccess: (saved) => {
        const regionMissing = saved.place.region === null && (!original || write.position);
        if (regionMissing) {
          notifications.show({
            color: 'amber',
            title: '행정구역을 확인하지 못했습니다',
            message: '장소는 저장했습니다. 행정구역은 비워 두고 나중에 다시 조회합니다.',
          });
        }
        if (original) {
          replaceOriginal(saved);
          form.reset(toFormValues(saved));
          notifications.show({ color: 'green', message: '저장했습니다.' });
        } else {
          guard.allowNextNavigation();
          notifications.show({ color: 'green', message: `'${saved.place.name}'을(를) 등록했습니다.` });
          navigate(`/places/${saved.place.id}`, { replace: true });
        }
      },
      onError: (error) => {
        // 다른 관리자가 먼저 고쳤다: 입력은 그대로 두고 최신 장소를 읽어 비교 화면을 띄운다.
        if (isApiError(error) && error.code === 'PLACE_VERSION_CONFLICT' && original) {
          // fetchQuery로 읽어야 401 같은 오류가 전역 처리(세션 만료 → 로그인)를 거친다.
          const placeId = original.place.id;
          queryClient
            .fetchQuery({ queryKey: placeKeys.detail(placeId), queryFn: () => places.get(placeId), staleTime: 0 })
            .then((latest) => {
              setConflict({ latest, base: toFormValues(original) });
              window.scrollTo({ top: 0, behavior: 'smooth' });
            })
            .catch(() => notifications.show({ color: 'red', message: '최신 장소 정보를 불러오지 못했습니다.' }));
          return;
        }
        // 준비되지 않았거나 만료된 업로드는 사진 목록 오류로 보여준다.
        if (isApiError(error) && error.code === 'PLACE_PHOTO_UPLOAD_UNAVAILABLE') {
          form.setError('photos', {
            message: '연결할 수 없는 새 사진이 있습니다(처리 전·만료·이미 사용). 새 사진을 빼고 다시 올려 주세요.',
          });
          return;
        }
        applyServerFieldErrors(error, form.setError, { fieldMap: PLACE_FIELD_MAP, messages: placeErrorMessage });
      },
    });
  });

  const showGenericError =
    !!mutation.error &&
    !hasFormFieldError(mutation.error, FORM_FIELDS, PLACE_FIELD_MAP) &&
    !(
      isApiError(mutation.error) &&
      (mutation.error.code === 'PLACE_PHOTO_UPLOAD_UNAVAILABLE' || mutation.error.code === 'PLACE_VERSION_CONFLICT')
    );

  /** 최신 장소를 새 기준으로 삼고(이후 저장은 최신 버전으로), 편집 값을 정한다. next가 null이면 내 변경을 버린다. */
  const rebase = (latest: AdminPlace, next: PlaceFormValues | null) => {
    queryClient.setQueryData(placeKeys.detail(latest.place.id), latest);
    replaceOriginal(latest);
    const latestValues = toFormValues(latest);
    form.reset(latestValues);
    if (next) {
      for (const key of Object.keys(next) as (keyof PlaceFormValues)[]) {
        if (JSON.stringify(next[key]) !== JSON.stringify(latestValues[key])) {
          form.setValue(key, next[key] as never, { shouldDirty: true });
        }
      }
    }
    mutation.reset();
    setConflict(null);
  };

  return { form, original, mutation, conflict, onSubmit, rebase, showGenericError, guard };
}
