import { Link, Outlet, useLocation } from 'react-router';
import { AppShell, Badge, Box, Burger, Button, Group, Menu, NavLink, Text, UnstyledButton } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { IconChevronDown, IconLogout, IconUserCircle } from '@tabler/icons-react';
import { BrandLogo } from '../components/BrandLogo';
import { EnvBadges } from '../components/EnvBadges';
import { hasPermission } from '../domain/permissions';
import { useCurrentSession } from '../features/auth/session';
import { useLogout } from '../features/auth/useLogout';
import { HOME_NAV, SECTION_NAV } from './navigation';

export function AppLayout() {
  const [opened, { toggle, close }] = useDisclosure();
  const { pathname } = useLocation();
  const { admin } = useCurrentSession();
  // 권한 없는 메뉴는 숨긴다. URL로 직접 들어오면 RequirePermission이 403을 보여준다.
  const items = [
    HOME_NAV,
    ...SECTION_NAV.filter((item) => !item.permission || hasPermission(admin.roleCodes, item.permission)),
  ];

  return (
    <AppShell
      header={{ height: 56 }}
      navbar={{ width: 220, breakpoint: 'sm', collapsed: { mobile: !opened } }}
      padding="lg"
    >
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between" wrap="nowrap">
          <Group gap="sm" wrap="nowrap">
            <Burger opened={opened} onClick={toggle} hiddenFrom="sm" size="sm" aria-label="메뉴 열기" />
            <UnstyledButton component={Link} to="/" aria-label="Plasurf Admin 홈">
              <Group gap={8} wrap="nowrap">
                <BrandLogo height={22} />
                <Text fw={600} size="sm" c="dimmed" visibleFrom="xs">
                  Admin
                </Text>
              </Group>
            </UnstyledButton>
            <EnvBadges />
          </Group>
          <UserMenu />
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="xs">
        {items.map((item) => (
          <NavLink
            key={item.path}
            component={Link}
            to={item.path}
            label={item.label}
            leftSection={<item.icon size={18} stroke={1.6} />}
            active={
              item.path === '/' ? pathname === '/' : pathname === item.path || pathname.startsWith(`${item.path}/`)
            }
            onClick={close}
          />
        ))}
      </AppShell.Navbar>

      <AppShell.Main>
        <Outlet />
      </AppShell.Main>
    </AppShell>
  );
}

function UserMenu() {
  const { admin } = useCurrentSession();
  const logout = useLogout();

  return (
    <Menu position="bottom-end" width={240}>
      <Menu.Target>
        <Button
          variant="subtle"
          color="gray"
          rightSection={<IconChevronDown size={14} />}
          px="xs"
          aria-label={admin.email}
          style={{ flexShrink: 0 }}
        >
          {/* 좁은 화면에서는 이메일 대신 아이콘만 보여주고, 이메일은 메뉴 안에 둔다. */}
          <Text size="sm" truncate maw={240} visibleFrom="sm">
            {admin.email}
          </Text>
          <Box hiddenFrom="sm" component="span" display="flex">
            <IconUserCircle size={20} />
          </Box>
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>{admin.email}</Menu.Label>
        <Menu.Label>현재 역할</Menu.Label>
        <Group gap={4} px="sm" pb="xs">
          {admin.roleCodes.length > 0 ? (
            admin.roleCodes.map((role) => (
              <Badge key={role} variant="light" size="sm">
                {role}
              </Badge>
            ))
          ) : (
            <Text size="xs" c="dimmed">
              부여된 역할 없음
            </Text>
          )}
        </Group>
        <Menu.Divider />
        <Menu.Item
          color="red"
          leftSection={<IconLogout size={16} />}
          onClick={() => logout.mutate()}
          disabled={logout.isPending}
        >
          로그아웃
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}
