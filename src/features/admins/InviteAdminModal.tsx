import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, Button, Group, Modal, MultiSelect, Stack, Text, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconAlertCircle, IconInfoCircle } from '@tabler/icons-react';
import { isApiError } from '../../clients/errors';
import { applyServerFieldErrors } from '../../components/formErrors';
import { ROLE_INFO } from '../../domain/admin';
import { EMAIL_PATTERN, GRANTABLE_ROLES, normalizeEmail, type GrantableRole } from '../../domain/adminAccounts';
import { useInviteAdmin } from './queries';

const schema = z.object({
  email: z.string().refine((v) => EMAIL_PATTERN.test(normalizeEmail(v)), '이메일 형식을 확인해 주세요.'),
  roleCodes: z.array(z.enum(GRANTABLE_ROLES)),
});
type Values = z.infer<typeof schema>;

export function InviteAdminModal({
  onClose,
  onInvited,
}: {
  onClose: () => void;
  /** 초대한 계정의 상세로 이동할 때 */
  onInvited?: (adminId: string) => void;
}) {
  const invite = useInviteAdmin();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', roleCodes: ['SUPERADMIN'] },
  });
  const noRole = form.watch('roleCodes').length === 0;

  const submit = form.handleSubmit((values) =>
    invite.mutate(
      { email: normalizeEmail(values.email), roleCodes: values.roleCodes },
      {
        onSuccess: (account) => {
          // 메일 접수 결과는 상세 화면에서 확인한다(pending → accepted·failed·unknown).
          notifications.show({
            color: 'green',
            title: `${account.email}을(를) 초대했습니다`,
            message: 'IAP 허용 목록에도 이 사람의 Google 계정을 추가해야 관리자 화면에 들어올 수 있습니다.',
            autoClose: 8000,
          });
          onClose();
          onInvited?.(account.id);
        },
        onError: (error) =>
          applyServerFieldErrors(error, form.setError, {
            messages: (field, code) =>
              code === 'DUPLICATE'
                ? '이미 등록된 관리자 이메일입니다.'
                : field === 'roleCodes'
                  ? '부여할 수 없는 역할입니다.'
                  : '이메일 형식을 확인해 주세요.',
          }),
      },
    ),
  );

  const showGenericError = !!invite.error && !(isApiError(invite.error) && invite.error.fieldErrors.length > 0);

  return (
    <Modal opened onClose={onClose} title="관리자 초대" centered>
      <form onSubmit={submit} noValidate>
        <Stack gap="md">
          {showGenericError && (
            <Alert color="red" icon={<IconAlertCircle />}>
              초대하지 못했습니다. 잠시 후 다시 시도해 주세요.
            </Alert>
          )}
          <Text size="sm" c="dimmed">
            회원 계정과 별개인 관리자 계정을 만들고, 비밀번호를 설정할 수 있는 일회용 링크를 이메일로 보냅니다.
          </Text>
          <TextInput
            label="이메일"
            type="email"
            data-autofocus
            {...form.register('email')}
            error={form.formState.errors.email?.message}
          />
          <Controller
            control={form.control}
            name="roleCodes"
            render={({ field, fieldState }) => (
              <MultiSelect
                label="초기 역할"
                description="여러 역할을 줄 수 있고, 권한은 합산됩니다."
                data={GRANTABLE_ROLES.map((role) => ({ value: role, label: role }))}
                renderOption={({ option }) => (
                  <Stack gap={0}>
                    <Text size="sm">{option.label}</Text>
                    <Text size="xs" c="dimmed">
                      {ROLE_INFO[option.value as GrantableRole].description}
                    </Text>
                  </Stack>
                )}
                value={field.value}
                onChange={(next) => field.onChange(next as GrantableRole[])}
                error={fieldState.error?.message}
              />
            )}
          />
          {noRole && (
            <Text size="xs" c="amber.6">
              역할 없이 초대하면 로그인해도 사용할 수 있는 기능이 없습니다.
            </Text>
          )}
          <Alert color="brand" icon={<IconInfoCircle />} p="xs">
            <Text size="xs">
              관리자 화면은 IAP 뒤에 있습니다. 초대한 사람의 Google 계정을 IAP 허용 목록에도 추가해야 합니다.
            </Text>
          </Alert>
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              취소
            </Button>
            <Button type="submit" loading={invite.isPending}>
              초대 메일 보내기
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
