import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, Modal, Select, Stack, TextInput } from '@mantine/core';
import { IconAlertCircle } from '@tabler/icons-react';
import { applyServerFieldErrors, hasFormFieldError } from '../../components/formErrors';
import { LABEL_TYPE_LABELS, LABEL_TYPES, type AdminLabel } from '../../domain/taxonomy';
import { DescriptionField, toDescription } from './DescriptionField';
import { taxonomyErrorMessage } from './messages';
import { useSaveLabel } from './queries';
import {
  ActiveField,
  CodeField,
  FormActions,
  SaveErrorAlert,
  taxonomyBaseShape,
  taxonomyChanges,
} from './taxonomyForm';

const schema = z.object({ ...taxonomyBaseShape, type: z.enum(LABEL_TYPES, '타입을 골라 주세요.') });
type Values = z.infer<typeof schema>;
const FORM_FIELDS = Object.keys(schema.shape);

export function LabelFormModal({ label, onClose }: { label: AdminLabel | null; onClose: () => void }) {
  const save = useSaveLabel();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: label
      ? {
          code: label.code,
          name: label.name,
          // 타입이 없는 기존 레이블은 수정할 때 고르게 한다.
          type: label.type ?? undefined,
          description: label.description ?? '',
          active: label.active,
        }
      : // 타입은 등록 때 반드시 고른다(기본값 없음).
        { code: '', name: '', description: '', active: true },
  });
  const active = form.watch('active');
  const deactivating = !!label?.active && !active;

  const submit = form.handleSubmit((values) => {
    const done = {
      onSuccess: onClose,
      onError: (error: unknown) => applyServerFieldErrors(error, form.setError, { messages: taxonomyErrorMessage }),
    };
    const next = { ...values, description: toDescription(values.description) };
    if (!label) return save.mutate({ mode: 'create', input: next }, done);
    const input = taxonomyChanges(next, label, ['name', 'type', 'description', 'active']);
    if (Object.keys(input).length === 0) return onClose();
    save.mutate({ mode: 'update', code: label.code, input }, done);
  });

  return (
    <Modal opened onClose={onClose} title={label ? '레이블 수정' : '레이블 추가'} centered>
      <form onSubmit={submit} noValidate>
        <Stack gap="md">
          {!!save.error && !hasFormFieldError(save.error, FORM_FIELDS) && <SaveErrorAlert error={save.error} />}
          <CodeField
            editing={!!label}
            example="late_night"
            registration={form.register('code')}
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
          <ActiveField
            checked={active}
            onChange={(checked) => form.setValue('active', checked, { shouldDirty: true })}
            description="중지하면 장소에 새로 붙일 수 없습니다. 이미 붙은 장소는 그대로 둡니다."
          />
          {deactivating && label.placeCount > 0 && (
            <Alert color="amber" icon={<IconAlertCircle />} title="사용 중인 레이블입니다">
              장소 {label.placeCount}곳에 붙어 있습니다. 중지해도 이 장소들의 레이블은 그대로 남습니다.
            </Alert>
          )}
          <FormActions onCancel={onClose} saving={save.isPending} />
        </Stack>
      </form>
    </Modal>
  );
}
