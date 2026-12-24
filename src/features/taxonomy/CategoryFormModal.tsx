import { RequestId } from '../../components/QueryStates';
import { Link } from 'react-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, Button, Group, Modal, NumberInput, Select, Stack, Switch, Text, TextInput } from '@mantine/core';
import { IconAlertCircle } from '@tabler/icons-react';
import { isApiError } from '../../clients/errors';
import { CATEGORY_ICON_LABELS, CategoryIcon } from '../../components/CategoryIcon';
import { applyServerFieldErrors } from '../../components/formErrors';
import { hasUnstorableChar, INVALID_CHARACTER_MESSAGE, normalizeText } from '../../domain/text';
import { CATEGORY_ICON_CODES, TAXONOMY_CODE_PATTERN, type AdminCategory } from '../../domain/taxonomy';
import { DescriptionField, descriptionSchema, toDescription } from './DescriptionField';
import { taxonomyErrorMessage } from './messages';
import { useSaveCategory } from './queries';

const schema = z.object({
  code: z.string().regex(TAXONOMY_CODE_PATTERN, taxonomyErrorMessage('code', 'INVALID_FORMAT')),
  name: z
    .string()
    .refine((v) => !hasUnstorableChar(v), INVALID_CHARACTER_MESSAGE)
    .refine((v) => normalizeText(v) !== '', '이름을 입력해 주세요.'),
  description: descriptionSchema,
  iconCode: z.enum(CATEGORY_ICON_CODES, '아이콘을 골라 주세요.'),
  sortOrder: z.number('숫자를 입력해 주세요.').int('정수를 입력해 주세요.'),
  active: z.boolean(),
});
type Values = z.infer<typeof schema>;

export function CategoryFormModal({
  category,
  nextSortOrder,
  onClose,
}: {
  /** null이면 새로 등록 */
  category: AdminCategory | null;
  nextSortOrder: number;
  onClose: () => void;
}) {
  const save = useSaveCategory();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: category
      ? {
          code: category.code,
          name: category.name,
          description: category.description ?? '',
          iconCode: category.iconCode as Values['iconCode'],
          sortOrder: category.sortOrder,
          active: category.active,
        }
      : { code: '', name: '', description: '', iconCode: 'coffee', sortOrder: nextSortOrder, active: true },
  });
  const deactivating = !!category?.active && !form.watch('active');

  const submit = form.handleSubmit((values) => {
    const done = {
      onSuccess: onClose,
      onError: (error: unknown) => applyServerFieldErrors(error, form.setError, { messages: taxonomyErrorMessage }),
    };
    const description = toDescription(values.description);
    if (!category) return save.mutate({ mode: 'create', input: { ...values, description } }, done);
    // 바뀐 필드만 보낸다.
    const input = {
      ...(normalizeText(values.name) !== category.name && { name: values.name }),
      ...(description !== category.description && { description }),
      ...(values.iconCode !== category.iconCode && { iconCode: values.iconCode }),
      ...(values.sortOrder !== category.sortOrder && { sortOrder: values.sortOrder }),
      ...(values.active !== category.active && { active: values.active }),
    };
    if (Object.keys(input).length === 0) return onClose();
    save.mutate({ mode: 'update', code: category.code, input }, done);
  });

  // 필드 오류로 옮길 수 없는 실패만 위에 알린다.
  const stillPrimaryCount =
    isApiError(save.error) && save.error.code === 'CATEGORY_STILL_PRIMARY'
      ? Number(save.error.details.affectedPlaceCount ?? 0)
      : null;
  const showGenericError =
    !!save.error && stillPrimaryCount === null && !(isApiError(save.error) && save.error.fieldErrors.length > 0);

  return (
    <Modal opened onClose={onClose} title={category ? '카테고리 수정' : '카테고리 추가'} centered>
      <form onSubmit={submit} noValidate>
        <Stack gap="md">
          {showGenericError && (
            <Alert color="red" icon={<IconAlertCircle />}>
              저장하지 못했습니다. 잠시 후 다시 시도해 주세요.
              <RequestId error={save.error} />
            </Alert>
          )}
          <TextInput
            label="코드"
            description={category ? '코드는 등록 후 바꿀 수 없습니다.' : '예: dessert_cafe · 등록 후 바꿀 수 없습니다.'}
            disabled={!!category}
            {...form.register('code')}
            error={form.formState.errors.code?.message}
          />
          <TextInput label="이름" {...form.register('name')} error={form.formState.errors.name?.message} />
          <DescriptionField
            value={form.watch('description')}
            description="어떤 장소에 적용할지 적습니다."
            registration={form.register('description')}
            error={form.formState.errors.description?.message}
          />
          <Controller
            control={form.control}
            name="iconCode"
            render={({ field, fieldState }) => (
              <Select
                label="아이콘"
                description="회원 화면에서 대표 카테고리로 표시할 아이콘"
                data={CATEGORY_ICON_CODES.map((code) => ({
                  value: code,
                  label: `${CATEGORY_ICON_LABELS[code]} (${code})`,
                }))}
                leftSection={<CategoryIcon iconCode={field.value} />}
                renderOption={({ option }) => (
                  <Group gap="xs">
                    <CategoryIcon iconCode={option.value} />
                    {option.label}
                  </Group>
                )}
                allowDeselect={false}
                value={field.value}
                onChange={(value) => value && field.onChange(value)}
                error={fieldState.error?.message}
              />
            )}
          />
          <Controller
            control={form.control}
            name="sortOrder"
            render={({ field, fieldState }) => (
              <NumberInput
                label="표시 순서"
                description="작은 수가 먼저 표시됩니다."
                allowDecimal={false}
                value={field.value}
                onChange={(value) => field.onChange(typeof value === 'number' ? value : Number.NaN)}
                error={fieldState.error?.message}
              />
            )}
          />
          <Controller
            control={form.control}
            name="active"
            render={({ field }) => (
              <Switch
                label="사용"
                description="중지하면 장소에 새로 고를 수 없습니다. 이미 붙은 장소는 그대로 둡니다."
                checked={field.value}
                onChange={(event) => field.onChange(event.currentTarget.checked)}
              />
            )}
          />
          {stillPrimaryCount !== null && category && (
            <Alert color="red" icon={<IconAlertCircle />} title="대표 카테고리로 쓰는 장소가 있습니다">
              <Stack gap="xs">
                <Text size="sm">
                  {stillPrimaryCount}곳이 이 카테고리를 대표로 씁니다. 장소마다 다른 대표 카테고리를 지정한 뒤 다시
                  비활성화해 주세요.
                </Text>
                <PlacesLink code={category.code} onNavigate={onClose} />
              </Stack>
            </Alert>
          )}
          {stillPrimaryCount === null && deactivating && category.primaryPlaceCount > 0 && (
            <Alert color="amber" icon={<IconAlertCircle />} title="먼저 대표 카테고리를 바꿔야 합니다">
              <Stack gap="xs">
                <Text size="sm">
                  {category.primaryPlaceCount}곳이 이 카테고리를 대표로 써서 지금은 비활성화할 수 없습니다.
                </Text>
                <PlacesLink code={category.code} onNavigate={onClose} />
              </Stack>
            </Alert>
          )}
          {deactivating && category.primaryPlaceCount === 0 && category.placeCount > 0 && (
            <Text size="xs" c="dimmed">
              일반 카테고리로 붙은 {category.placeCount}곳은 그대로 유지되고, 새로 고를 때만 목록에서 빠집니다.
            </Text>
          )}
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              취소
            </Button>
            <Button type="submit" loading={save.isPending}>
              저장
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}

/** 이 카테고리를 대표로 쓰는 장소 목록 (primaryCategoryCode 검색) */
function PlacesLink({ code, onNavigate }: { code: string; onNavigate: () => void }) {
  return (
    <Button
      component={Link}
      to={`/places?category=${encodeURIComponent(code)}`}
      size="xs"
      variant="light"
      onClick={onNavigate}
      w="fit-content"
    >
      대표로 쓰는 장소 보기
    </Button>
  );
}
