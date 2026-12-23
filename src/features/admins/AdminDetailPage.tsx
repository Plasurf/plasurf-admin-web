import { isApiError } from '../../clients/errors';
import { useState, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { Badge, Box, Button, Group, List, Modal, Paper, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconSend } from '@tabler/icons-react';
import { PageHeader } from '../../components/PageHeader';
import { QueryError, SectionLoader } from '../../components/QueryStates';
import { formatDateTime } from '../../components/format';
import type { AdminAccountDetail, GrantableRole } from '../../domain/adminAccounts';
import { PERMISSION_LABELS, permissionsOf } from '../../domain/permissions';
import { useCurrentSession } from '../auth/session';
import { AdminStatusBadge, DeliveryBadge, invitationText } from './AdminStatus';
import { useAdminAccount, useChangeRole, useReissueInvitation } from './queries';
import { RoleHistory } from './RoleHistory';
import { RoleTags } from './RoleTags';

export function AdminDetailPage() {
  const { adminId = '' } = useParams();
  const account = useAdminAccount(adminId);

  if (account.isPending) return <SectionLoader />;
  if (account.isError) {
    return (
      <>
        <PageHeader title="관리자" back={{ to: '/admins', label: '관리자 목록' }} />
        <QueryError
          error={account.error}
          onRetry={() => void account.refetch()}
          notFoundMessage="관리자를 찾을 수 없습니다."
        />
      </>
    );
  }
  return <AdminDetail account={account.data} />;
}

function AdminDetail({ account }: { account: AdminAccountDetail }) {
  const { admin: me } = useCurrentSession();
  const changeRole = useChangeRole();
  const reissue = useReissueInvitation();
  const [pendingRevoke, setPendingRevoke] = useState<GrantableRole | null>(null);
  const isMe = account.id === me.id;
  const permissions = permissionsOf(account.roleCodes);

  const runChange = (role: GrantableRole, grant: boolean) =>
    changeRole.mutate(
      { adminId: account.id, role, grant },
      {
        onSuccess: () =>
          notifications.show({ color: 'green', message: `${role} 역할을 ${grant ? '부여' : '해제'}했습니다.` }),
        onError: () =>
          notifications.show({ color: 'red', message: '역할을 바꾸지 못했습니다. 정보를 새로 불러왔습니다.' }),
      },
    );

  const runReissue = () =>
    reissue.mutate(account.id, {
      onSuccess: ({ invitationDelivery }) =>
        notifications.show(
          invitationDelivery.status === 'failed'
            ? {
                color: 'amber',
                message:
                  '메일 발송이 실패해 새 링크를 활성화하지 않았습니다. 이메일 주소를 확인하고 다시 재발급해 주세요.',
              }
            : {
                color: 'green',
                message:
                  '재발급을 요청했습니다. 메일 발송 접수가 확인되면 새 링크가 활성화되고 이전 링크는 폐기됩니다.',
              },
        ),
      // 409 ADMIN_NOT_INVITED: 그사이 계정이 활성화됐다. 재발급 후 상세를 다시 읽어 최신 상태를 보여준다.
      onError: (error) =>
        notifications.show(
          isApiError(error) && error.code === 'ADMIN_NOT_INVITED'
            ? {
                color: 'blue',
                message: '이미 활성화된 계정이라 초대 링크를 보내지 않았습니다. 최신 상태를 불러왔습니다.',
              }
            : { color: 'red', message: '초대 링크를 재발급하지 못했습니다.' },
        ),
    });

  const invitation = account.status === 'invited' ? invitationText(account) : null;

  return (
    <Box maw={880}>
      <PageHeader
        back={{ to: '/admins', label: '관리자 목록' }}
        title={
          <Group gap="sm" component="span">
            {account.email}
            {isMe && (
              <Badge size="sm" variant="outline">
                나
              </Badge>
            )}
          </Group>
        }
        description={
          <Text span size="xs" ff="monospace" c="dimmed">
            {account.id}
          </Text>
        }
      />

      <Stack gap="lg">
        <Section title="계정">
          <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
            <Field label="상태">
              <AdminStatusBadge account={account} showDelivery={false} />
            </Field>
            <Field label="등록">{formatDateTime(account.createdAt)}</Field>
            <Field label="활성화">
              {account.activatedAt ? (
                formatDateTime(account.activatedAt)
              ) : (
                <Text span c="dimmed" size="sm">
                  {account.status === 'invited' ? '비밀번호 설정 전' : '기록 없음'}
                </Text>
              )}
            </Field>
          </SimpleGrid>
          {invitation && (
            <Paper withBorder p="md" radius="md" bg={invitation.warn ? 'red.0' : 'gray.0'}>
              <Group justify="space-between" align="flex-start" gap="sm">
                <Stack gap={2}>
                  <Text size="sm" fw={500}>
                    초대 링크
                  </Text>
                  <Text size="sm" c={invitation.warn ? 'red.8' : undefined}>
                    {invitation.text}
                  </Text>
                  {invitation.note && (
                    <Text size="xs" c="dimmed">
                      {invitation.note}
                    </Text>
                  )}
                  {account.invitationDelivery && <DeliveryBadge delivery={account.invitationDelivery} withTime />}
                  {account.invitationDelivery?.status === 'failed' && (
                    <Text size="xs" c="red.8">
                      발송 서비스에서 실패가 확인됐습니다. 이메일 주소를 확인하고 재발급해 주세요.
                    </Text>
                  )}
                  {account.invitationDelivery?.status === 'unknown' && (
                    <Text size="xs" c="amber.6">
                      시한 안에 접수 여부를 확인하지 못했습니다. 메일이 도착하지 않았다면 재발급해 주세요.
                    </Text>
                  )}
                  {account.invitationIssuedBy && (
                    <Text size="xs" c="dimmed">
                      초대한 관리자: {account.invitationIssuedBy.email}
                    </Text>
                  )}
                  <Text size="xs" c="dimmed">
                    링크는 메일 발송 접수가 확인되면 활성화돼 24시간 동안 쓸 수 있습니다. 재발급한 링크가 활성화되면
                    이전 링크는 폐기됩니다. 초대한 관리자가 초대 권한을 잃으면 쓰지 않은 링크도 폐기됩니다.
                  </Text>
                </Stack>
                <Button
                  size="sm"
                  variant={invitation.warn ? 'filled' : 'light'}
                  leftSection={<IconSend size={14} />}
                  onClick={runReissue}
                  loading={reissue.isPending}
                >
                  초대 링크 재발급
                </Button>
              </Group>
            </Paper>
          )}
        </Section>

        <Section
          title="역할"
          description="태그로 역할을 추가·해제합니다. 변경은 이 관리자의 다음 요청부터 적용되고, 해제해도 계정과 감사 이력은 남습니다."
        >
          <RoleTags
            account={account}
            me={me}
            busy={changeRole.isPending}
            onAdd={(role) => runChange(role, true)}
            onRemove={(role) => setPendingRevoke(role)}
          />
        </Section>

        <Section title="권한" description="보유 역할의 권한을 합친 결과입니다.">
          {permissions.length > 0 ? (
            <List size="sm" spacing={4}>
              {permissions.map((p) => (
                <List.Item key={p}>{PERMISSION_LABELS[p]}</List.Item>
              ))}
            </List>
          ) : (
            <Text size="sm" c="dimmed">
              사용할 수 있는 관리 기능이 없습니다.
            </Text>
          )}
          {account.roleCodes.includes('OWNER') && !account.roleCodes.includes('SUPERADMIN') && (
            <Text size="xs" c="dimmed">
              OWNER만으로는 장소 관리·신고 처리 같은 운영 업무를 할 수 없습니다. SUPERADMIN 역할도 필요합니다.
            </Text>
          )}
        </Section>

        <Section title="역할 이력" description="누가 언제 역할을 부여·해제했는지 보여줍니다. 해제해도 이력은 남습니다.">
          <RoleHistory adminId={account.id} />
        </Section>
      </Stack>

      <Modal
        opened={!!pendingRevoke}
        onClose={() => setPendingRevoke(null)}
        title={pendingRevoke ? `${pendingRevoke} 역할 해제` : ''}
        centered
      >
        {pendingRevoke && (
          <Stack gap="md">
            <Text size="sm">
              <b>{account.email}</b>의 {pendingRevoke} 역할을 해제합니다. 다음 요청부터 해당 권한을 쓸 수 없습니다.
            </Text>
            {isMe && (
              <Text size="sm" c="amber.6">
                자신의 역할입니다. 해제하면 장소 관리·신고 처리 같은 운영 화면을 쓸 수 없게 됩니다. OWNER로서 다시
                부여할 수 있습니다.
              </Text>
            )}
            <Text size="xs" c="dimmed">
              이 관리자가 초대 권한을 잃으면, 그가 보낸 초대 링크 중 아직 쓰지 않은 것은 폐기됩니다.
            </Text>
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setPendingRevoke(null)}>
                취소
              </Button>
              <Button
                color="red"
                onClick={() => {
                  runChange(pendingRevoke, false);
                  setPendingRevoke(null);
                }}
              >
                해제
              </Button>
            </Group>
          </Stack>
        )}
      </Modal>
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

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Stack gap={4}>
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Box fz="sm">{children}</Box>
    </Stack>
  );
}
