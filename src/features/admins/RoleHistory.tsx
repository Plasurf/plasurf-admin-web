import { Badge, Group, Text, Timeline } from '@mantine/core';
import { IconMinus, IconPlus } from '@tabler/icons-react';
import { QueryError, SectionLoader } from '../../components/QueryStates';
import { formatDateTime } from '../../components/format';
import { useRoleAssignments } from './queries';
import { toRoleEvents } from './roleEvents';

/** 역할 부여·해제 이력. 누가 언제 바꿨는지 보여준다(데이터 모델 admin_role_assignments). */
export function RoleHistory({ adminId }: { adminId: string }) {
  const history = useRoleAssignments(adminId);
  if (history.isPending) return <SectionLoader />;
  if (history.isError) return <QueryError error={history.error} onRetry={() => void history.refetch()} />;
  const events = toRoleEvents(history.data);
  if (events.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        역할 이력이 없습니다.
      </Text>
    );
  }
  return (
    <Timeline bulletSize={20} lineWidth={2}>
      {events.map((event) => (
        <Timeline.Item
          key={event.key}
          color={event.kind === 'grant' ? 'brand' : 'gray'}
          bullet={event.kind === 'grant' ? <IconPlus size={11} /> : <IconMinus size={11} />}
          title={
            <Group gap="xs">
              <Text size="sm" fw={500}>
                {event.roleCode} {event.kind === 'grant' ? '부여' : '해제'}
              </Text>
              {event.current && (
                <Badge size="xs" variant="light">
                  현재 보유
                </Badge>
              )}
            </Group>
          }
        >
          <Text size="xs" c="dimmed" mt={2}>
            {formatDateTime(event.at)} · {event.by ? event.by.email : '초기 설정·시스템'}
          </Text>
        </Timeline.Item>
      ))}
    </Timeline>
  );
}
