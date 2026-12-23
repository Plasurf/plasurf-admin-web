import { RequestId } from '../../components/QueryStates';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, Button, Group, Modal, Select, Stack, Switch, TextInput } from '@mantine/core';
import { IconAlertCircle } from '@tabler/icons-react';
import { isApiError } from '../../clients/errors';
import { applyServerFieldErrors } from '../../components/formErrors';
import { hasUnstorableChar, INVALID_CHARACTER_MESSAGE, normalizeText } from '../../domain/text';
import { LABEL_TYPE_LABELS, LABEL_TYPES, TAXONOMY_CODE_PATTERN, type AdminLabel } from '../../domain/taxonomy';
import { DescriptionField, descriptionSchema, toDescription } from './DescriptionField';
import { taxonomyErrorMessage } from './messages';
import { useSaveLabel } from './queries';

const schema = z.object({
  code: z.string().regex(TAXONOMY_CODE_PATTERN, taxonomyErrorMessage('code', 'INVALID_FORMAT')),
  name: z
    .string()
    .refine((v) => !hasUnstorableChar(v), INVALID_CHARACTER_MESSAGE)
    .refine((v) => normalizeText(v) !== '', '이름을 입력해 주세요.'),
  type: z.enum(LABEL_TYPES, '타입을 골라 주세요.'),
  description: descriptionSchema,
  active: z.boolean(),
});
type Values = z.infer<typeof schema>;

export function LabelFormModal({ label, onClose }: { label: AdminLabel | null; onClose: () => void }) {
  const save = useSaveLabel();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: label
      ? {
          code: label.code,
          name: label.name,
          type: label.type,
          description: label.description ?? '',
          active: label.active,
        }
      : // 타입은 등록 때 반드시 고른다(기본값 없음).
        { code: '', name: '', description: '', active: true },
  });
  const deactivating = !!label?.active && !form.watch('active');

  const submit = form.handleSubmit((values) => {
    const done = {
      onSuccess: onClose,
      onError: (error: unknown) => applyServerFieldErrors(error, form.setError, { messages: taxonomyErrorMessage }),
    };
    const description = toDescription(values.description);
    if (!label) return save.mutate({ mode: 'create', input: { ...values, description } }, done);
    const input = {
      ...(normalizeText(values.name) !== label.name && { name: values.name }),
      ...(values.type !== label.type && { type: values.type }),
      ...(description !== label.description && { description }),
      ...(values.active !== label.active && { active: values.active }),
    };
    if (Object.keys(input).length === 0) return onClose();
    save.mutate({ mode: 'update', code: label.code, input }, done);
  });

  const showGenericError = !!save.error && !(isApiError(save.error) && save.error.fieldErrors.length > 0);

  return (
    <Modal opened onClose={onClose} title={label ? '레이블 수정' : '레이블 추가'} centered>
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
            description={label ? '코드는 등록 후 바꿀 수 없습니다.' : '예: late_night · 등록 후 바꿀 수 없습니다.'}
            disabled={!!label}
            {...form.register('code')}
            error={form.formState.errors.code?.message}
          />
          <TextInput label="이름" {...form.register('name')} error={form.formState.errors.name?.message} />
          <Controller
            control={form.control}
            name="type"
            render={({ field, fieldState }) => (
              <Select
                label="타입"
                description={label ? '타입을 바꿔도 코드와 장소 연결은 그대로입니다.' : undefined}
                placeholder="타입 선택"
                data={LABEL_TYPES.map((type) => ({ value: type, label: LABEL_TYPE_LABELS[type] }))}
                allowDeselect={false}
                value={field.value ?? null}
                onChange={(value) => value && field.onChange(value)}
                error={fieldState.error?.message}
              />
            )}
          />
          <DescriptionField
            value={form.watch('description')}
            description="어떤 근거로 부여할지 적습니다."
            registration={form.register('description')}
            error={form.formState.errors.description?.message}
          />
          <Controller
            control={form.control}
            name="active"
            render={({ field }) => (
              <Switch
                label="사용"
                description="중지하면 장소에 새로 붙일 수 없습니다. 이미 붙은 장소는 그대로 둡니다."
                checked={field.value}
                onChange={(event) => field.onChange(event.currentTarget.checked)}
              />
            )}
          />
          {deactivating && label.placeCount > 0 && (
            <Alert color="amber" icon={<IconAlertCircle />} title="사용 중인 레이블입니다">
              장소 {label.placeCount}곳에 붙어 있습니다. 중지해도 이 장소들의 레이블은 그대로 남습니다.
            </Alert>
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
