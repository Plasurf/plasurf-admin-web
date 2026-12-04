import { Badge, Button, CloseButton, Group, Menu, Stack, Text, Tooltip } from '@mantine/core';
import { IconLock, IconPlus } from '@tabler/icons-react';
import { ROLE_INFO, type AdminIdentity, type RoleCode } from '../../domain/admin';
import {
  GRANTABLE_ROLES,
  ROLE_CHANGE_DENIAL_MESSAGES,
  roleChangeDenial,
  type AdminAccountSummary,
  type GrantableRole,
} from '../../domain/adminAccounts';

/**
 * 보유 역할을 태그로 보여주고 태그 단위로 추가·제거한다.
 * 역할이 늘어나도 같은 형태로 쓸 수 있고, 권한은 보유 역할의 합집합이다.
 */
export function RoleTags({
  account,
  me,
  busy,
  onAdd,
  onRemove,
}: {
  account: AdminAccountSummary;
  me: AdminIdentity;
  busy: boolean;
  onAdd: (role: GrantableRole) => void;
  onRemove: (role: GrantableRole) => void;
}) {
  // OWNER를 앞에 두고 나머지는 정의 순서대로
  const held = [...account.roleCodes].sort((a, b) => Number(b === 'OWNER') - Number(a === 'OWNER'));
  const addable = GRANTABLE_ROLES.filter(
    (role) => !account.roleCodes.includes(role) && !roleChangeDenial(me, account, role),
  );

  return (
    <Group gap={6} wrap="wrap">
      {held.map((role) => (
        <RoleTag key={role} role={role} account={account} me={me} busy={busy} onRemove={onRemove} />
      ))}
      {held.length === 0 && (
        <Text size="sm" c="dimmed">
          역할 없음
        </Text>
      )}
      {addable.length > 0 && (
        <Menu position="bottom-start" width={280}>
          <Menu.Target>
            <Button size="compact-xs" variant="subtle" leftSection={<IconPlus size={12} />} disabled={busy}>
              역할
            </Button>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Label>부여할 역할</Menu.Label>
            {addable.map((role) => (
              <Menu.Item key={role} onClick={() => onAdd(role)}>
                <Stack gap={0}>
                  <Text size="sm" fw={500}>
                    {role}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {ROLE_INFO[role].description}
                  </Text>
                </Stack>
              </Menu.Item>
            ))}
          </Menu.Dropdown>
        </Menu>
      )}
    </Group>
  );
}

function RoleTag({
  role,
  account,
  me,
  busy,
  onRemove,
}: {
  role: RoleCode;
  account: AdminAccountSummary;
  me: AdminIdentity;
  busy: boolean;
  onRemove: (role: GrantableRole) => void;
}) {
  const denial = roleChangeDenial(me, account, role);
  const color = role === 'OWNER' ? 'dark' : 'indigo';

  // 제거할 수 없는 역할은 잠금 표시와 이유를 보여준다.
  if (denial) {
    return (
      <Tooltip label={ROLE_CHANGE_DENIAL_MESSAGES[denial]} multiline w={240}>
        <Badge
          size="md"
          variant={role === 'OWNER' ? 'filled' : 'light'}
          color={color}
          leftSection={<IconLock size={11} />}
        >
          {role}
        </Badge>
      </Tooltip>
    );
  }
  return (
    <Badge
      size="md"
      variant="light"
      color={color}
      pr={2}
      rightSection={
        <CloseButton
          size="xs"
          variant="transparent"
          c="indigo"
          aria-label={`${role} 역할 해제`}
          disabled={busy}
          onClick={() => onRemove(role as GrantableRole)}
        />
      }
    >
      {role}
    </Badge>
  );
}
