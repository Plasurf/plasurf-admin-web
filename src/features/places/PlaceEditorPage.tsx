import { useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Alert,
  Box,
  Button,
  Group,
  MultiSelect,
  Paper,
  Radio,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Textarea,
  Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconAlertCircle } from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { useClients } from '../../clients/ClientProvider';
import { isApiError } from '../../clients/errors';
import { CategoryIcon } from '../../components/CategoryIcon';
import { PageHeader } from '../../components/PageHeader';
import { QueryError, SectionLoader, RequestId } from '../../components/QueryStates';
import { applyServerFieldErrors, hasFormFieldError } from '../../components/formErrors';
import { toKstInput } from '../../components/format';
import { useUnsavedChangesGuard } from '../../components/useUnsavedChangesGuard';
import {
  BUSINESS_STATUSES,
  BUSINESS_STATUS_LABELS,
  PLACE_PHOTO_MAX,
  type AdminPlace,
  type BusinessStatus,
  type PlaceRegion,
} from '../../domain/place';
import { LOCATION_DETAIL_MAX_LENGTH, PLACE_DESCRIPTION_MAX_LENGTH, todayInKorea } from '../../domain/placeRules';
import { textLength } from '../../domain/text';
import { useCategories, useLabels } from '../taxonomy/queries';
import { BusinessStatusBadge } from './BusinessStatusBadge';
import { MapPicker } from './MapPicker';
import { PlacePhotosField } from './PlacePhotosField';
import {
  PLACE_FIELD_MAP,
  makePlaceSchema,
  parseCoordinatePair,
  placeErrorMessage,
  toFormValues,
  toPlaceWrite,
  type PlaceFormValues,
} from './placeForm';
import { ConflictPanel } from './ConflictPanel';
import { analyzeConflict, mergeValues } from './placeConflict';
import { placeKeys } from '../../lib/queryKeys';
import { useCreatePlace, usePlace, useUpdatePlace } from './queries';

export function PlaceNewPage() {
  return <PlaceEditor initial={null} />;
}

export function PlaceEditPage() {
  const { placeId = '' } = useParams();
  const place = usePlace(placeId);
  if (place.isPending) return <SectionLoader />;
  // 이미 읽은 장소가 있으면 백그라운드 재조회가 실패해도 편집 화면(과 입력 중인 값)을 유지한다.
  if (place.isError && !place.data) {
    return (
      <>
        <PageHeader title="장소" back={{ to: '/places', label: '장소 목록' }} />
        <QueryError
          error={place.error}
          onRetry={() => void place.refetch()}
          notFoundMessage="장소를 찾을 수 없습니다."
        />
      </>
    );
  }
  return <PlaceEditor key={placeId} initial={place.data} />;
}

/** 폼의 필드 이름. 이 밖의 필드 오류(예: expectedVersion)는 일반 오류로 보여준다. */
const FORM_FIELDS = Object.keys(toFormValues(null));

function PlaceEditor({ initial }: { initial: AdminPlace | null }) {
  const navigate = useNavigate();
  const categories = useCategories();
  const labels = useLabels();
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

  const create = useCreatePlace();
  // 편집을 시작한(또는 충돌 후 다시 맞춘) 장소의 버전을 expectedVersion으로 보낸다.
  const update = useUpdatePlace(original?.place.id ?? '', () => originalRef.current?.version ?? '');
  const mutation = original ? update : create;
  /** 409 이후 다시 읽은 최신 장소와, 편집을 시작했던 값 */
  const [conflict, setConflict] = useState<{ latest: AdminPlace; base: PlaceFormValues } | null>(null);
  const resolver: Resolver<PlaceFormValues> = (values, context, options) =>
    zodResolver(makePlaceSchema(originalRef.current))(values, context, options);

  const form = useForm<PlaceFormValues>({ resolver, defaultValues: toFormValues(original) });
  const { register, control, watch, setValue, formState } = form;
  const guard = useUnsavedChangesGuard(formState.isDirty && !mutation.isPending);
  const [uploadingPhotos, setUploadingPhotos] = useState(0);

  const values = watch();
  const latitude = Number(values.latitude);
  const longitude = Number(values.longitude);
  const hasPosition =
    values.latitude.trim() !== '' &&
    values.longitude.trim() !== '' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);
  const positionChanged =
    !original || latitude !== original.place.position.latitude || longitude !== original.place.position.longitude;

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
          setOriginal(saved);
          originalRef.current = saved;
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

  /** 최신 장소를 새 기준으로 삼고(이후 저장은 최신 버전으로), 편집 값을 정한다. */
  const rebase = (latest: AdminPlace, next: PlaceFormValues | null) => {
    queryClient.setQueryData(placeKeys.detail(latest.place.id), latest);
    setOriginal(latest);
    originalRef.current = latest;
    const latestValues = toFormValues(latest);
    form.reset(latestValues);
    if (next) {
      for (const key of Object.keys(next) as (keyof PlaceFormValues)[]) {
        if (JSON.stringify(next[key]) !== JSON.stringify(latestValues[key])) {
          setValue(key, next[key] as never, { shouldDirty: true });
        }
      }
    }
    mutation.reset();
    setConflict(null);
  };

  const theirs = conflict ? toFormValues(conflict.latest) : null;
  // 충돌 화면이 떠 있는 동안에도 입력을 고칠 수 있으므로 지금 값으로 비교한다.
  const analysis = conflict && theirs ? analyzeConflict(conflict.base, values, theirs) : null;
  const categoryName = (code: string) => categoryByCode.get(code)?.name ?? code;
  const labelName = (code: string) => (labels.data ?? []).find((l) => l.code === code)?.name ?? code;

  // 사용 중지된 분류는 새로 고를 수 없지만, 이미 붙어 있으면 그대로 보여준다.
  const originalCategoryCodes = original?.place.categories.map((c) => c.code) ?? [];
  const categoryOptions = (categories.data ?? []).map((c) => ({
    value: c.code,
    label: c.active ? c.name : `${c.name} (중지)`,
    disabled: !c.active && !originalCategoryCodes.includes(c.code),
  }));
  const originalLabelCodes = original?.place.labels.map((l) => l.code) ?? [];
  const labelOptions = (labels.data ?? []).map((l) => ({
    value: l.code,
    label: l.active ? l.name : `${l.name} (중지)`,
    disabled: !l.active && !originalLabelCodes.includes(l.code),
  }));
  const categoryByCode = new Map((categories.data ?? []).map((c) => [c.code, c]));

  const changeStatus = (next: BusinessStatus) => {
    setValue('businessStatus', next, { shouldDirty: true });
    const base = original ? original.place.businessStatus : 'operating';
    if (next === base && original) {
      // 원래 상태로 돌아오면 원래 확인 정보를 되살린다.
      setValue('businessStatusSource', original.businessStatusSource ?? '', { shouldDirty: true });
      setValue('businessStatusVerifiedAt', toKstInput(original.businessStatusVerifiedAt), { shouldDirty: true });
    } else if (next !== base) {
      // 상태를 바꾸려면 새 확인 정보가 필요하다. 확인 시각은 지금으로 채우고 출처는 새로 입력받는다.
      if (original && values.businessStatusSource === (original.businessStatusSource ?? '')) {
        setValue('businessStatusSource', '', { shouldDirty: true });
      }
      setValue('businessStatusVerifiedAt', toKstInput(new Date().toISOString()), { shouldDirty: true });
    }
  };

  const statusChanged = original
    ? values.businessStatus !== original.place.businessStatus
    : values.businessStatus !== 'operating';
  const isDefaultOperating =
    values.businessStatus === 'operating' && !values.businessStatusSource.trim() && !values.businessStatusVerifiedAt;

  return (
    <Box maw={880}>
      <PageHeader
        back={{ to: '/places', label: '장소 목록' }}
        title={
          original ? (
            <Group gap="sm" component="span">
              {original.place.name}
              <BusinessStatusBadge status={original.place.businessStatus} size="md" />
            </Group>
          ) : (
            '장소 등록'
          )
        }
        description={
          original ? (
            <Text span size="xs" ff="monospace" c="dimmed">
              {original.place.id}
            </Text>
          ) : (
            '이름·좌표·카테고리는 필수입니다.'
          )
        }
      />

      <form onSubmit={onSubmit} noValidate>
        <Stack gap="lg">
          {conflict && theirs && analysis && (
            <ConflictPanel
              latest={conflict.latest}
              mine={values}
              theirs={theirs}
              analysis={analysis}
              names={{ category: categoryName, label: labelName }}
              onApply={(choices) => {
                const merged = mergeValues(values, theirs, analysis, choices);
                rebase(conflict.latest, merged);
                notifications.show({
                  color: 'brand',
                  message: '최신 정보에 반영했습니다. 확인한 뒤 다시 저장하세요.',
                });
              }}
              onDiscard={() => {
                rebase(conflict.latest, null);
                notifications.show({ message: '내 변경을 버리고 최신 정보로 맞췄습니다.' });
              }}
            />
          )}
          {showGenericError && (
            <Alert color="red" icon={<IconAlertCircle />}>
              저장하지 못했습니다. 잠시 후 다시 시도해 주세요.
              <RequestId error={mutation.error} />
            </Alert>
          )}

          <Section title="기본 정보">
            <TextInput label="장소 이름" withAsterisk {...register('name')} error={formState.errors.name?.message} />
            <Textarea
              label="장소 소개"
              placeholder="장소의 분위기나 특징을 일반 텍스트로 적습니다."
              description={`회원·비회원의 장소 상세에 표시됩니다. 비우고 저장하면 소개가 사라집니다. (${textLength(values.description)}/${PLACE_DESCRIPTION_MAX_LENGTH}자)`}
              autosize
              minRows={3}
              maxRows={8}
              {...register('description')}
              error={formState.errors.description?.message}
            />
          </Section>

          <Section
            title="위치"
            description="방문 위치 좌표(WGS84)는 필수입니다. 주소는 확인된 경우에만 전체 표기로 입력합니다."
          >
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput
                label="위도"
                withAsterisk
                inputMode="decimal"
                placeholder="37.5446"
                {...register('latitude')}
                onPaste={(event) => {
                  const pair = parseCoordinatePair(event.clipboardData.getData('text'));
                  if (!pair) return;
                  event.preventDefault();
                  setValue('latitude', pair.latitude, { shouldDirty: true, shouldValidate: formState.isSubmitted });
                  setValue('longitude', pair.longitude, { shouldDirty: true, shouldValidate: formState.isSubmitted });
                }}
                error={formState.errors.latitude?.message}
              />
              <TextInput
                label="경도"
                withAsterisk
                inputMode="decimal"
                placeholder="127.0473"
                {...register('longitude')}
                error={formState.errors.longitude?.message}
              />
            </SimpleGrid>
            <Text size="xs" c="dimmed" mt={-8}>
              '37.5446, 127.0473'처럼 위도·경도를 한 번에 붙여 넣으면 나눠 넣습니다.
            </Text>
            <MapPicker
              position={hasPosition ? { latitude, longitude } : null}
              onPick={(lat, lng) => {
                setValue('latitude', String(lat), { shouldDirty: true, shouldValidate: formState.isSubmitted });
                setValue('longitude', String(lng), { shouldDirty: true, shouldValidate: formState.isSubmitted });
              }}
            />
            <RegionBox region={original?.place.region ?? null} pending={positionChanged} isNew={!original} />
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput label="도로명주소" placeholder="서울 성동구 서울숲2길 18" {...register('roadAddress')} />
              <TextInput label="지번주소" placeholder="서울 성동구 성수동1가 123-4" {...register('lotAddress')} />
            </SimpleGrid>
            <TextInput
              label="상세 위치"
              placeholder="2층, 골목 안쪽 파란 대문"
              description={`층·호수·출입구 안내 (${textLength(values.locationDetail)}/${LOCATION_DETAIL_MAX_LENGTH}자)`}
              {...register('locationDetail')}
              error={formState.errors.locationDetail?.message}
            />
          </Section>

          <Section
            title="분류"
            description="확인할 수 있는 정보로만 부여합니다. 확인되지 않은 특성은 추정해 붙이지 않습니다."
          >
            <Controller
              control={control}
              name="categoryCodes"
              render={({ field, fieldState }) => (
                <MultiSelect
                  label="카테고리"
                  withAsterisk
                  placeholder={field.value.length ? undefined : '하나 이상 고르세요'}
                  data={categoryOptions}
                  value={field.value}
                  onChange={(next) => {
                    field.onChange(next);
                    const primary = form.getValues('primaryCategoryCode');
                    if (!primary || !next.includes(primary)) {
                      setValue('primaryCategoryCode', next[0] ?? null, { shouldDirty: true });
                    }
                  }}
                  error={fieldState.error?.message}
                  disabled={categories.isPending}
                />
              )}
            />
            {values.categoryCodes.length > 0 && (
              <Controller
                control={control}
                name="primaryCategoryCode"
                render={({ field, fieldState }) => (
                  <Radio.Group
                    label="대표 카테고리"
                    description="장소의 중심적인 성격을 가장 잘 나타내는 것 하나"
                    value={field.value}
                    onChange={field.onChange}
                    error={fieldState.error?.message}
                  >
                    <Group mt="xs" gap="md">
                      {values.categoryCodes.map((code) => {
                        const category = categoryByCode.get(code);
                        return (
                          <Radio
                            key={code}
                            value={code}
                            label={
                              <Group gap={4} component="span">
                                <CategoryIcon iconCode={category?.iconCode ?? ''} />
                                {category?.name ?? code}
                              </Group>
                            }
                          />
                        );
                      })}
                    </Group>
                  </Radio.Group>
                )}
              />
            )}
            <Controller
              control={control}
              name="labelCodes"
              render={({ field }) => (
                <MultiSelect
                  label="레이블"
                  placeholder={field.value.length ? undefined : '선택 사항'}
                  data={labelOptions}
                  value={field.value}
                  onChange={field.onChange}
                  searchable
                  disabled={labels.isPending}
                />
              )}
            />
          </Section>

          <Section
            title="영업 상태"
            description="장소는 기본적으로 영업 중으로 간주합니다. 휴업·폐업·재영업이 확인되면 상태와 함께 확인 출처·시각을 기록합니다."
          >
            <Group gap="sm">
              <SegmentedControl
                value={values.businessStatus}
                onChange={(next) => changeStatus(next as BusinessStatus)}
                data={BUSINESS_STATUSES.map((s) => ({ value: s, label: BUSINESS_STATUS_LABELS[s] }))}
              />
              {isDefaultOperating && (
                <Text size="sm" c="dimmed">
                  기본값 (영업 상태를 확인한 기록 없음)
                </Text>
              )}
            </Group>
            {statusChanged && original && (
              <Text size="sm" c="amber.6">
                {BUSINESS_STATUS_LABELS[original.place.businessStatus]} →{' '}
                {BUSINESS_STATUS_LABELS[values.businessStatus]}로 바꾸려면 이번 확인의 출처와 시각을 입력해 주세요.
              </Text>
            )}
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput
                label="확인 출처"
                placeholder="현장 확인, 구청 공지, 전화 확인 등"
                withAsterisk={values.businessStatus !== 'operating' || statusChanged}
                {...register('businessStatusSource')}
                error={formState.errors.businessStatusSource?.message}
              />
              <TextInput
                label="확인 시각 (한국 시간)"
                type="datetime-local"
                withAsterisk={values.businessStatus !== 'operating' || statusChanged}
                {...register('businessStatusVerifiedAt')}
                error={formState.errors.businessStatusVerifiedAt?.message}
              />
            </SimpleGrid>
            {values.businessStatus === 'closed' && (
              <Text size="xs" c="dimmed">
                폐업 장소는 일반 검색·추천에서 빠지지만 회원의 저장·기록과 직접 링크는 유지됩니다.
              </Text>
            )}
          </Section>

          <Section
            title="개업일"
            description="실제로 확인된 개업일만 입력합니다. 서비스 등록일로 대신하지 않습니다. 개업 후 30일 동안 OPEN으로 표시됩니다."
          >
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput
                label="개업일"
                type="date"
                max={todayInKorea()}
                {...register('openedOn')}
                error={formState.errors.openedOn?.message}
              />
              <TextInput
                label="확인 출처"
                placeholder="운영사 공지, 현장 확인 등"
                {...register('openingSource')}
                error={formState.errors.openingSource?.message}
              />
            </SimpleGrid>
          </Section>

          <Section
            title={`사진 (${values.photos.length}/${PLACE_PHOTO_MAX})`}
            description="공용 장소 사진입니다. 회원의 리뷰·게시글 사진과 따로 관리합니다."
          >
            <Controller
              control={control}
              name="photos"
              render={({ field, fieldState }) => (
                <PlacePhotosField
                  photos={field.value}
                  onChange={field.onChange}
                  onPendingChange={setUploadingPhotos}
                  error={fieldState.error?.message}
                />
              )}
            />
          </Section>

          <Box
            pos="sticky"
            bottom={0}
            py="sm"
            bg="var(--mantine-color-body)"
            style={{ borderTop: '1px solid var(--mantine-color-gray-3)', zIndex: 2 }}
          >
            <Group justify="space-between">
              <Text size="sm" c="dimmed">
                {formState.isDirty ? '저장하지 않은 변경이 있습니다.' : original ? '변경 사항 없음' : ''}
              </Text>
              <Group gap="sm">
                <Button component={Link} to="/places" variant="default">
                  {original ? '목록으로' : '취소'}
                </Button>
                <Button
                  type="submit"
                  loading={mutation.isPending}
                  disabled={(!!original && !formState.isDirty) || uploadingPhotos > 0 || !!conflict}
                >
                  {uploadingPhotos > 0 ? '사진 올리는 중…' : original ? '저장' : '등록'}
                </Button>
              </Group>
            </Group>
          </Box>
        </Stack>
      </form>
      {guard.confirmModal}
    </Box>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Paper withBorder radius="md" p="lg">
      <Stack gap="md">
        <Stack gap={2}>
          <Title order={2} size="h5">
            {title}
          </Title>
          {description && (
            <Text size="sm" c="dimmed">
              {description}
            </Text>
          )}
        </Stack>
        {children}
      </Stack>
    </Paper>
  );
}

/** 행정구역은 서버가 좌표로 조회한다. 화면에서는 읽기만 한다. */
function RegionBox({ region, pending, isNew }: { region: PlaceRegion | null; pending: boolean; isNew: boolean }) {
  const parts: [string, string | null][] = [
    ['시·도', region?.sido ?? null],
    ['시·군·구', region?.sigungu ?? null],
    ['읍·면·동', region?.eupmyeondong ?? null],
  ];
  return (
    <Box p="sm" bg="gray.0" bdrs="md">
      <Text size="sm" fw={500} mb={4}>
        행정구역{' '}
        <Text span size="xs" c="dimmed">
          (좌표로 자동 조회)
        </Text>
      </Text>
      {isNew ? (
        <Text size="sm" c="dimmed">
          저장할 때 좌표로 조회합니다. 확인되지 않은 단계는 비워 둡니다.
        </Text>
      ) : (
        <>
          <Group gap="lg">
            {parts.map(([label, value]) => (
              <Text key={label} size="sm">
                <Text span c="dimmed">
                  {label}{' '}
                </Text>
                {value ?? (
                  <Text span c="dimmed">
                    미확인
                  </Text>
                )}
              </Text>
            ))}
          </Group>
          {pending && (
            <Text size="xs" c="amber.6" mt={4}>
              좌표가 바뀌었습니다. 저장하면 새 좌표로 다시 조회합니다.
            </Text>
          )}
        </>
      )}
    </Box>
  );
}
