import type { ReactNode } from 'react';
import { Controller, type UseFormReturn } from 'react-hook-form';
import {
  Box,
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
import { CategoryIcon } from '../../components/CategoryIcon';
import { toKstInput } from '../../components/format';
import {
  BUSINESS_STATUSES,
  BUSINESS_STATUS_LABELS,
  PLACE_PHOTO_MAX,
  type AdminPlace,
  type BusinessStatus,
  type PlaceRegion,
} from '../../domain/place';
import {
  LOCATION_DETAIL_MAX_LENGTH,
  PLACE_DESCRIPTION_MAX_LENGTH,
  PLACE_NAME_MAX_LENGTH,
  todayInKorea,
} from '../../domain/placeRules';
import { textLength } from '../../domain/text';
import { useCategories, useLabels } from '../taxonomy/queries';
import { MapPicker } from './MapPicker';
import { PlacePhotosField } from './PlacePhotosField';
import { parseCoordinatePair, type PlaceFormValues } from './placeForm';

/**
 * 장소 편집 화면의 섹션. 모두 같은 폼(react-hook-form)과 편집 기준 장소(original, 등록이면 null)를 받는다.
 */
interface SectionProps {
  form: UseFormReturn<PlaceFormValues>;
  original: AdminPlace | null;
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

export function BasicInfoSection({ form }: SectionProps) {
  const { register, formState } = form;
  return (
    <Section title="기본 정보">
      <TextInput
        label="장소 이름"
        withAsterisk
        description={`${textLength(form.watch('name'))}/${PLACE_NAME_MAX_LENGTH}자`}
        {...register('name')}
        error={formState.errors.name?.message}
      />
      <Textarea
        label="장소 소개"
        placeholder="장소의 분위기나 특징을 일반 텍스트로 적습니다."
        description={`회원·비회원의 장소 상세에 표시됩니다. 비우고 저장하면 소개가 사라집니다. (${textLength(form.watch('description'))}/${PLACE_DESCRIPTION_MAX_LENGTH}자)`}
        autosize
        minRows={3}
        maxRows={8}
        {...register('description')}
        error={formState.errors.description?.message}
      />
    </Section>
  );
}

export function LocationSection({ form, original }: SectionProps) {
  const { register, setValue, formState } = form;
  const [latitudeText, longitudeText, locationDetail] = form.watch(['latitude', 'longitude', 'locationDetail']);
  const latitude = Number(latitudeText);
  const longitude = Number(longitudeText);
  const hasPosition =
    latitudeText.trim() !== '' &&
    longitudeText.trim() !== '' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);
  const positionChanged =
    !original || latitude !== original.place.position.latitude || longitude !== original.place.position.longitude;
  const setPosition = (lat: string, lng: string) => {
    setValue('latitude', lat, { shouldDirty: true, shouldValidate: formState.isSubmitted });
    setValue('longitude', lng, { shouldDirty: true, shouldValidate: formState.isSubmitted });
  };

  return (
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
            setPosition(pair.latitude, pair.longitude);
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
        onPick={(lat, lng) => setPosition(String(lat), String(lng))}
      />
      <RegionBox region={original?.place.region ?? null} pending={positionChanged} isNew={!original} />
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <TextInput label="도로명주소" placeholder="서울 성동구 서울숲2길 18" {...register('roadAddress')} />
        <TextInput label="지번주소" placeholder="서울 성동구 성수동1가 123-4" {...register('lotAddress')} />
      </SimpleGrid>
      <TextInput
        label="상세 위치"
        placeholder="2층, 골목 안쪽 파란 대문"
        description={`층·호수·출입구 안내 (${textLength(locationDetail)}/${LOCATION_DETAIL_MAX_LENGTH}자)`}
        {...register('locationDetail')}
        error={formState.errors.locationDetail?.message}
      />
    </Section>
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

export function ClassificationSection({ form, original }: SectionProps) {
  const { control, setValue } = form;
  const categories = useCategories();
  const labels = useLabels();
  const categoryCodes = form.watch('categoryCodes');
  const categoryByCode = new Map((categories.data ?? []).map((c) => [c.code, c]));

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

  return (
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
      {categoryCodes.length > 0 && (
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
                {categoryCodes.map((code) => {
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
  );
}

export function BusinessStatusSection({ form, original }: SectionProps) {
  const { register, setValue, formState } = form;
  const [status, source, verifiedAt] = form.watch([
    'businessStatus',
    'businessStatusSource',
    'businessStatusVerifiedAt',
  ]);

  const changeStatus = (next: BusinessStatus) => {
    setValue('businessStatus', next, { shouldDirty: true });
    const base = original ? original.place.businessStatus : 'operating';
    if (next === base && original) {
      // 원래 상태로 돌아오면 원래 확인 정보를 되살린다.
      setValue('businessStatusSource', original.businessStatusSource ?? '', { shouldDirty: true });
      setValue('businessStatusVerifiedAt', toKstInput(original.businessStatusVerifiedAt), { shouldDirty: true });
    } else if (next !== base) {
      // 상태를 바꾸려면 새 확인 정보가 필요하다. 확인 시각은 지금으로 채우고 출처는 새로 입력받는다.
      if (original && source === (original.businessStatusSource ?? '')) {
        setValue('businessStatusSource', '', { shouldDirty: true });
      }
      setValue('businessStatusVerifiedAt', toKstInput(new Date().toISOString()), { shouldDirty: true });
    }
  };

  const statusChanged = original ? status !== original.place.businessStatus : status !== 'operating';
  const isDefaultOperating = status === 'operating' && !source.trim() && !verifiedAt;
  const verificationRequired = status !== 'operating' || statusChanged;

  return (
    <Section
      title="영업 상태"
      description="장소는 기본적으로 영업 중으로 간주합니다. 휴업·폐업·재영업이 확인되면 상태와 함께 확인 출처·시각을 기록합니다."
    >
      <Group gap="sm">
        <SegmentedControl
          value={status}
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
          {BUSINESS_STATUS_LABELS[original.place.businessStatus]} → {BUSINESS_STATUS_LABELS[status]}로 바꾸려면 이번
          확인의 출처와 시각을 입력해 주세요.
        </Text>
      )}
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <TextInput
          label="확인 출처"
          placeholder="예: 매장 안내문 현장 확인 — 12월 31일까지 휴업"
          description="출처 유형과 확인한 내용을 적습니다. 실제 적용일과 공개 근거 링크를 알면 함께 남깁니다."
          withAsterisk={verificationRequired}
          {...register('businessStatusSource')}
          error={formState.errors.businessStatusSource?.message}
        />
        <TextInput
          label="확인 시각 (한국 시간)"
          description="근거를 확인한 시각입니다. 실제 적용일은 출처에 적습니다."
          type="datetime-local"
          withAsterisk={verificationRequired}
          {...register('businessStatusVerifiedAt')}
          error={formState.errors.businessStatusVerifiedAt?.message}
        />
      </SimpleGrid>
      {status === 'closed' && (
        <Text size="xs" c="dimmed">
          폐업 장소는 일반 검색·추천에서 빠지지만 회원의 저장·기록과 직접 링크는 유지됩니다.
        </Text>
      )}
    </Section>
  );
}

export function OpeningSection({ form }: SectionProps) {
  const { register, formState } = form;
  return (
    <Section
      title="개업일"
      description="해당 업소·지점이 일반 손님을 처음 받은 날로 확인된 날짜만 입력합니다. 개업 예정일, 사업자 등록일, 인허가일, 서비스 등록일로 대신하지 않습니다. 개업 후 30일 동안 OPEN으로 표시됩니다."
    >
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <TextInput
          label="개업일"
          description="일 단위로 확정할 수 없으면 비워 둡니다. 같은 업소가 이전하거나 재영업해도 최초 개업일을 유지합니다."
          type="date"
          max={todayInKorea()}
          {...register('openedOn')}
          error={formState.errors.openedOn?.message}
        />
        <TextInput
          label="확인 출처"
          placeholder="예: 공식 SNS 공지 — 성수점 3월 2일부터 영업"
          description="출처 유형과 지점·날짜를 확인한 내용을 적습니다. 공개 근거 링크가 있으면 함께 남깁니다."
          {...register('openingSource')}
          error={formState.errors.openingSource?.message}
        />
      </SimpleGrid>
    </Section>
  );
}

export function PhotosSection({
  form,
  onUploadingChange,
}: SectionProps & {
  /** 올리거나 처리 중인 장수. 저장 버튼을 막는 데 쓴다. */
  onUploadingChange: (count: number) => void;
}) {
  return (
    <Section
      title={`사진 (${form.watch('photos').length}/${PLACE_PHOTO_MAX})`}
      description="공용 장소 사진입니다. 회원의 리뷰·게시글 사진과 따로 관리합니다."
    >
      <Controller
        control={form.control}
        name="photos"
        render={({ field, fieldState }) => (
          <PlacePhotosField
            photos={field.value}
            onChange={field.onChange}
            onPendingChange={onUploadingChange}
            error={fieldState.error?.message}
          />
        )}
      />
    </Section>
  );
}
