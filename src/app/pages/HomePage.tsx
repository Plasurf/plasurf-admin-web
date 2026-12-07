import type { ReactNode } from 'react';
import { Link } from 'react-router';
import {
  Alert,
  Badge,
  Card,
  Group,
  Loader,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  ThemeIcon,
  Title,
  UnstyledButton,
} from '@mantine/core';
import { IconAlertCircle, IconChevronRight } from '@tabler/icons-react';
import { formatDateTime } from '../../components/format';
import { hasPermission } from '../../domain/permissions';
import { previewState, previewTitle } from '../../features/moderation/targetTitle';
import { useCurrentSession } from '../../features/auth/session';
import { AdminStatusBadge, needsReissue } from '../../features/admins/AdminStatus';
import { useAdminAccounts } from '../../features/admins/queries';
import {
  useActiveRestrictionCount,
  useRecentReportTargets,
  useTemporarilyClosedPlaceCount,
  useUnrestrictedTargetCount,
} from '../../features/home/queries';
import { RestrictionBadge, TargetTypeBadge, targetPath } from '../../features/moderation/parts';
import { SECTION_NAV } from '../navigation';

/** 로그인 후 첫 화면: 역할에 맞는 오늘의 운영 요약과 바로가기 */
export function HomePage() {
  const { admin } = useCurrentSession();
  const roles = admin.roleCodes;
  const can = (p: Parameters<typeof hasPermission>[1]) => hasPermission(roles, p);
  const ownerOnly = roles.includes('OWNER') && !roles.includes('SUPERADMIN');
  const sections = SECTION_NAV.filter((item) => !item.permission || can(item.permission));

  const unrestricted = useUnrestrictedTargetCount(can('reports:read'));
  const restrictions = useActiveRestrictionCount(can('reports:read'));
  const closedPlaces = useTemporarilyClosedPlaceCount(can('places:manage'));
  const admins = useAdminAccounts(can('admins:manage'));
  const invitesToCheck = (admins.data ?? []).filter(
    (a) => needsReissue(a) || ['failed', 'unknown'].includes(a.invitationDelivery?.status ?? ''),
  );

  return (
    <Stack gap="lg" maw={1080}>
      <Stack gap={6}>
        <Title order={1} size="h2">
          관리자 콘솔
        </Title>
        <Group gap="xs">
          <Text c="dimmed">{admin.email}</Text>
          {roles.map((role) => (
            <Badge key={role} variant="light">
              {role}
            </Badge>
          ))}
        </Group>
      </Stack>

      {roles.length === 0 && (
        <Alert color="amber" icon={<IconAlertCircle />} title="부여된 역할이 없습니다">
          사용할 수 있는 관리 기능이 없습니다. 필요한 역할은 OWNER 또는 SUPERADMIN에게 요청하세요.
        </Alert>
      )}
      {ownerOnly && (
        <Alert color="brand" icon={<IconAlertCircle />} title="OWNER 역할만 가지고 있습니다">
          관리자 초대와 역할 관리만 할 수 있습니다. 신고 처리·장소 관리 같은 운영 업무에는 SUPERADMIN 역할도 필요합니다.
        </Alert>
      )}

      {(can('reports:read') || can('places:manage') || can('admins:manage')) && (
        <SimpleGrid cols={{ base: 1, xs: 2, md: 4 }} spacing="md">
          {can('reports:read') && (
            <>
              <StatCard
                label="제한 없는 신고 대상"
                query={unrestricted}
                hint="신고는 있지만 노출 제한이 없는 대상"
                to="/reports?status=unrestricted"
              />
              <StatCard label="적용 중인 제한" query={restrictions} hint="검토·해제 대상" to="/reports/restrictions" />
            </>
          )}
          {can('places:manage') && (
            <StatCard
              label="휴업 장소"
              query={closedPlaces}
              hint="재영업 여부를 다시 확인할 장소"
              to="/places?status=temporarilyClosed"
            />
          )}
          {can('admins:manage') && (
            <StatCard
              label="확인할 초대"
              query={{
                data: admins.data ? invitesToCheck.length : undefined,
                isPending: admins.isPending,
                isError: admins.isError,
              }}
              hint="링크 만료·폐기 또는 메일 발송 실패"
              to="/admins"
              warn={invitesToCheck.length > 0}
            />
          )}
        </SimpleGrid>
      )}

      {(can('reports:read') || (can('admins:manage') && invitesToCheck.length > 0)) && (
        <SimpleGrid cols={{ base: 1, md: can('reports:read') && invitesToCheck.length > 0 ? 2 : 1 }} spacing="md">
          {can('reports:read') && <RecentReportTargets />}
          {can('admins:manage') && invitesToCheck.length > 0 && (
            <Panel title="확인할 초대" to="/admins" linkLabel="관리자 목록">
              {invitesToCheck.map((account) => (
                <Row key={account.id} to={`/admins/${account.id}`}>
                  <Text size="sm" truncate>
                    {account.email}
                  </Text>
                  <AdminStatusBadge account={account} />
                </Row>
              ))}
            </Panel>
          )}
        </SimpleGrid>
      )}

      {sections.length > 0 && (
        <Stack gap="xs">
          <Text size="sm" fw={500} c="dimmed">
            바로가기
          </Text>
          <SimpleGrid cols={{ base: 1, xs: 2, md: 4 }} spacing="sm">
            {sections.map((item) => (
              <Card key={item.path} component={Link} to={item.path} withBorder radius="md" padding="md">
                <Group wrap="nowrap" gap="sm">
                  <ThemeIcon variant="light" radius="md">
                    <item.icon size={18} stroke={1.6} />
                  </ThemeIcon>
                  <Text fw={500} size="sm">
                    {item.label}
                  </Text>
                </Group>
              </Card>
            ))}
          </SimpleGrid>
        </Stack>
      )}
    </Stack>
  );
}

function StatCard({
  label,
  query,
  hint,
  to,
  warn = false,
}: {
  label: string;
  query: { data?: number; isPending: boolean; isError: boolean };
  hint: string;
  to: string;
  warn?: boolean;
}) {
  return (
    <UnstyledButton component={Link} to={to} aria-label={`${label} 보기`}>
      <Paper withBorder radius="md" p="md" h="100%">
        <Text size="sm" c="dimmed">
          {label}
        </Text>
        <Group gap={6} align="baseline" mt={4}>
          {query.isPending ? (
            <Loader size="xs" />
          ) : (
            <Text fz={28} fw={700} c={warn ? 'red.7' : undefined} data-testid={`stat-${label}`}>
              {query.isError || query.data === undefined ? '—' : query.data}
            </Text>
          )}
        </Group>
        <Text size="xs" c="dimmed" mt={4}>
          {hint}
        </Text>
      </Paper>
    </UnstyledButton>
  );
}

function RecentReportTargets() {
  const recent = useRecentReportTargets(true);
  return (
    <Panel title="최근 신고 대상" to="/reports" linkLabel="대상별 신고">
      {recent.isPending ? (
        <Loader size="xs" />
      ) : recent.isError ? (
        <Text size="sm" c="dimmed">
          불러오지 못했습니다.
        </Text>
      ) : recent.data.length === 0 ? (
        <Text size="sm" c="dimmed">
          접수된 신고가 없습니다.
        </Text>
      ) : (
        recent.data.map((target) => (
          <Row
            key={`${target.targetType}:${target.targetId}`}
            to={targetPath(target.targetType, target.targetId)}
            state={previewState(target.targetPreview)}
          >
            <Group gap={6} wrap="nowrap" miw={0}>
              <TargetTypeBadge type={target.targetType} />
              <Text size="sm" truncate>
                {previewTitle(target.targetType, target.targetId, target.targetPreview)}
              </Text>
            </Group>
            <Group gap="xs" wrap="nowrap">
              <Text size="xs" c="dimmed">
                {target.reportCount}건 · {formatDateTime(target.latestReportedAt)}
              </Text>
              {target.activeRestrictionId && <RestrictionBadge restricted />}
            </Group>
          </Row>
        ))
      )}
    </Panel>
  );
}

function Panel({
  title,
  to,
  linkLabel,
  children,
}: {
  title: string;
  to: string;
  linkLabel: string;
  children: ReactNode;
}) {
  return (
    <Paper withBorder radius="md" p="md">
      <Group justify="space-between" mb="sm">
        <Text fw={600}>{title}</Text>
        <Text component={Link} to={to} size="xs" c="brand">
          {linkLabel} →
        </Text>
      </Group>
      <Stack gap={4}>{children}</Stack>
    </Paper>
  );
}

function Row({ to, state, children }: { to: string; state?: unknown; children: ReactNode }) {
  return (
    <UnstyledButton component={Link} to={to} state={state} px="xs" py={6} style={{ borderRadius: 6 }}>
      <Group wrap="nowrap" gap="sm">
        <Group justify="space-between" wrap="nowrap" gap="sm" style={{ flex: 1, minWidth: 0 }}>
          {children}
        </Group>
        <IconChevronRight size={14} color="var(--mantine-color-gray-5)" />
      </Group>
    </UnstyledButton>
  );
}
