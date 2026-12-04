import { Link } from 'react-router';
import { Alert, Badge, Card, Group, SimpleGrid, Stack, Text, ThemeIcon, Title } from '@mantine/core';
import { IconAlertCircle, IconChevronRight } from '@tabler/icons-react';
import { hasPermission } from '../../domain/permissions';
import { useCurrentSession } from '../../features/auth/session';
import { SECTION_NAV } from '../navigation';

/** 로그인 후 첫 화면. 집계 API가 정해지기 전까지는 권한별 바로가기만 보여준다. */
export function HomePage() {
  const { admin } = useCurrentSession();
  const sections = SECTION_NAV.filter((item) => !item.permission || hasPermission(admin.roleCodes, item.permission));
  const roles = admin.roleCodes;
  const ownerOnly = roles.includes('OWNER') && !roles.includes('SUPERADMIN');

  return (
    <Stack gap="lg" maw={960}>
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
        <Alert color="yellow" icon={<IconAlertCircle />} title="부여된 역할이 없습니다">
          사용할 수 있는 관리 기능이 없습니다. 필요한 역할은 OWNER 또는 SUPERADMIN에게 요청하세요.
        </Alert>
      )}
      {ownerOnly && (
        <Alert color="blue" icon={<IconAlertCircle />} title="OWNER 역할만 가지고 있습니다">
          관리자 초대와 역할 관리만 할 수 있습니다. 신고 처리·장소 관리 같은 운영 업무에는 SUPERADMIN 역할도 필요합니다.
        </Alert>
      )}

      {sections.length > 0 && (
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
          {sections.map((item) => (
            <Card key={item.path} component={Link} to={item.path} withBorder radius="md" padding="lg">
              <Group justify="space-between" wrap="nowrap" align="flex-start">
                <Group wrap="nowrap" align="flex-start">
                  <ThemeIcon variant="light" size="lg" radius="md">
                    <item.icon size={20} stroke={1.6} />
                  </ThemeIcon>
                  <Stack gap={4}>
                    <Text fw={600}>{item.label}</Text>
                    <Text size="sm" c="dimmed">
                      {item.description}
                    </Text>
                  </Stack>
                </Group>
                <IconChevronRight size={18} />
              </Group>
            </Card>
          ))}
        </SimpleGrid>
      )}
    </Stack>
  );
}
