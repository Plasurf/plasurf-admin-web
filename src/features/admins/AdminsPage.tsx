import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Badge, Button, Group, Table, Text } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import { PageHeader } from '../../components/PageHeader';
import { QueryError, SectionLoader } from '../../components/QueryStates';
import { formatDateTime } from '../../components/format';
import { useCurrentSession } from '../auth/session';
import { AdminStatusBadge, RoleBadges } from './AdminStatus';
import { InviteAdminModal } from './InviteAdminModal';
import { useAdminAccounts } from './queries';

/** 관리자 목록은 요약만 보여준다. 역할 변경·재발급은 상세 화면에서 한다. */
export function AdminsPage() {
  const { admin: me } = useCurrentSession();
  const navigate = useNavigate();
  const accounts = useAdminAccounts();
  const [inviting, setInviting] = useState(false);

  return (
    <>
      <PageHeader
        title="관리자"
        description="관리자를 눌러 역할을 바꾸거나 초대 링크를 재발급합니다."
        actions={
          <Button leftSection={<IconPlus size={16} />} onClick={() => setInviting(true)}>
            관리자 초대
          </Button>
        }
      />

      {accounts.isPending ? (
        <SectionLoader />
      ) : accounts.isError ? (
        <QueryError error={accounts.error} onRetry={() => void accounts.refetch()} />
      ) : (
        <Table.ScrollContainer minWidth={640}>
          <Table verticalSpacing="sm" highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>이메일</Table.Th>
                <Table.Th>상태</Table.Th>
                <Table.Th>역할</Table.Th>
                <Table.Th>등록</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {accounts.data.map((account) => (
                <Table.Tr
                  key={account.id}
                  style={{ cursor: 'pointer' }}
                  onClick={() => navigate(`/admins/${account.id}`)}
                >
                  <Table.Td>
                    <Group gap="xs" wrap="nowrap">
                      <Text
                        component={Link}
                        to={`/admins/${account.id}`}
                        size="sm"
                        fw={500}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {account.email}
                      </Text>
                      {account.id === me.id && (
                        <Badge size="xs" variant="outline">
                          나
                        </Badge>
                      )}
                    </Group>
                  </Table.Td>
                  <Table.Td>
                    <AdminStatusBadge account={account} />
                  </Table.Td>
                  <Table.Td>
                    <RoleBadges roleCodes={account.roleCodes} />
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm" c="dimmed">
                      {formatDateTime(account.createdAt)}
                    </Text>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}

      {inviting && (
        <InviteAdminModal onClose={() => setInviting(false)} onInvited={(id) => navigate(`/admins/${id}`)} />
      )}
    </>
  );
}
