import { RequestId } from '../../components/QueryStates';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, Button, Group, Modal, MultiSelect, Stack, Text, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconAlertCircle, IconInfoCircle } from '@tabler/icons-react';
import { useClients } from '../../clients/ClientProvider';
import { isApiError, isValidationFailed } from '../../clients/errors';
import { emailSchema } from '../../lib/emailSchema';
import { applyServerFieldErrors } from '../../components/formErrors';
import { ROLE_INFO } from '../../domain/admin';
import {
  GRANTABLE_ROLES,
  normalizeEmail,
  type AdminAccountSummary,
  type GrantableRole,
} from '../../domain/adminAccounts';
import { AdminStatusBadge, DeliveryBadge } from './AdminStatus';
import { useInviteAdmin } from './queries';

const schema = z.object({
  email: emailSchema,
  // 역할 없이 초대할 수 없다(400 ADMIN_INVALID).
  roleCodes: z.array(z.enum(GRANTABLE_ROLES)).min(1, '역할을 하나 이상 골라 주세요.'),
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
  const { adminAccounts } = useClients();
  /** 중복(409)이거나 응답을 받지 못했을 때 이메일로 계정을 확인한 결과 */
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', roleCodes: ['SUPERADMIN'] },
  });

  const [checking, setChecking] = useState(false);

  /**
   * GET /admins?email=…(정규화한 이메일)로 같은 이메일의 계정을 찾아 결과를 보여준다. 초대는 자동으로 다시 보내지 않는다.
   * plasurf-docs product/scenarios/administration.md#초대-결과를-확인하고-이어서-처리한다
   */
  const checkByEmail = async (email: string, inUse: boolean) => {
    setChecking(true);
    try {
      const found = (await adminAccounts.list({ email })).items[0] ?? null;
      setLookup(found ? { kind: inUse ? 'inUse' : 'recovered', account: found } : { kind: 'notFound' });
    } catch {
      setLookup({ kind: 'failed', email, inUse });
    } finally {
      setChecking(false);
    }
  };

  const submit = form.handleSubmit((values) => {
    setLookup(null);
    invite.mutate(
      { email: normalizeEmail(values.email), roleCodes: values.roleCodes },
      {
        onSuccess: (account) => {
          // 메일 접수 결과는 상세 화면에서 확인한다(pending → accepted·failed·unknown).
          notifications.show({
            color: 'green',
            title: '관리자 초대를 등록했습니다',
            message: '관리자 상세에서 초대 메일 발송 상태를 확인할 수 있습니다.',
            autoClose: 8000,
          });
          onClose();
          onInvited?.(account.id);
        },
        onError: async (error, variables) => {
          // 이메일 형식 오류는 fieldErrors 없는 400 VALIDATION_FAILED로 온다. 코드로 알아보고 이메일 칸에 표시한다.
          if (isValidationFailed(error)) {
            form.setError('email', { message: '이메일 형식을 확인해 주세요.' }, { shouldFocus: true });
            return;
          }
          const handled = applyServerFieldErrors(error, form.setError, {
            messages: (_field, code) =>
              code === 'REQUIRED'
                ? '역할을 하나 이상 골라 주세요.'
                : code === 'DUPLICATE'
                  ? '같은 역할을 두 번 고를 수 없습니다.'
                  : '부여할 수 없는 역할입니다.',
          });
          if (handled) return;
          // 중복이거나 응답을 받지 못했으면(일시 장애 포함) 같은 이메일의 계정이 있는지 확인한다.
          const inUse = isApiError(error) && error.code === 'ADMIN_EMAIL_IN_USE';
          const noAnswer = !isApiError(error) || error.status >= 500;
          if (!inUse && !noAnswer) return;
          await checkByEmail(variables.email, inUse);
        },
      },
    );
  });

  const openAccount = (id: string) => {
    onClose();
    onInvited?.(id);
  };

  const showGenericError =
    !!invite.error &&
    !lookup &&
    !isValidationFailed(invite.error) &&
    !(isApiError(invite.error) && invite.error.fieldErrors.length > 0);

  return (
    <Modal opened onClose={onClose} title="관리자 초대" centered>
      <form onSubmit={submit} noValidate>
        <Stack gap="md">
          {lookup && (
            <LookupNotice
              lookup={lookup}
              onOpen={openAccount}
              checking={checking}
              onRetry={(failed) => void checkByEmail(failed.email, failed.inUse)}
            />
          )}
          {showGenericError && (
            <Alert color="red" icon={<IconAlertCircle />}>
              초대하지 못했습니다. 잠시 후 다시 시도해 주세요.
              <RequestId error={invite.error} />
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

type FailedLookup = { kind: 'failed'; email: string; inUse: boolean };
type Lookup = { kind: 'inUse' | 'recovered'; account: AdminAccountSummary } | { kind: 'notFound' } | FailedLookup;

/** 중복·응답 없음 뒤 이메일로 확인한 결과 안내 */
function LookupNotice({
  lookup,
  onOpen,
  checking,
  onRetry,
}: {
  lookup: Lookup;
  onOpen: (adminId: string) => void;
  checking: boolean;
  onRetry: (failed: FailedLookup) => void;
}) {
  if (lookup.kind === 'notFound') {
    return (
      <Alert color="gray" icon={<IconInfoCircle />}>
        초대가 만들어지지 않았습니다. 다시 보낼 수 있습니다.
      </Alert>
    );
  }
  if (lookup.kind === 'failed') {
    return (
      <Alert color="red" icon={<IconAlertCircle />}>
        <Stack gap="xs">
          <Text size="sm">초대 결과를 확인하지 못했습니다. 입력한 내용은 그대로 두었습니다.</Text>
          <Button size="xs" variant="light" w="fit-content" loading={checking} onClick={() => onRetry(lookup)}>
            다시 확인
          </Button>
        </Stack>
      </Alert>
    );
  }
  const { account } = lookup;
  return (
    <Alert
      color={lookup.kind === 'inUse' ? 'amber' : 'brand'}
      icon={<IconInfoCircle />}
      title={lookup.kind === 'inUse' ? '이미 등록된 관리자입니다' : '응답을 받지 못했지만 계정이 만들어져 있습니다'}
    >
      <Stack gap="xs">
        <Group gap="xs">
          <Text size="sm">{account.email}</Text>
          <AdminStatusBadge account={account} showDelivery={false} />
          {/* 최신 초대 메일 발송 상태(접수됨 포함) */}
          {account.status === 'invited' && account.invitationDelivery && (
            <DeliveryBadge delivery={account.invitationDelivery} withTime />
          )}
        </Group>
        <Text size="xs" c="dimmed">
          {lookup.kind === 'inUse'
            ? '새로 초대하지 않았고 역할도 바꾸지 않았습니다. 초대 링크가 필요하면 계정에서 재발급하세요.'
            : '메일 발송 상태와 초대 링크는 계정에서 확인할 수 있습니다.'}
        </Text>
        <Button size="xs" variant="light" w="fit-content" onClick={() => onOpen(account.id)}>
          계정 보기
        </Button>
      </Stack>
    </Alert>
  );
}
