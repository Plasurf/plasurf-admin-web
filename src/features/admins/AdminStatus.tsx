import { Badge, Group, Text } from '@mantine/core';
import { formatDateTime } from '../../components/format';
import {
  INVITATION_DELIVERY_LABELS,
  type AdminAccountSummary,
  type InvitationDelivery,
} from '../../domain/adminAccounts';

/** 활성화된 초대 링크가 있고 아직 만료되지 않았는지 */
function hasUsableLink(account: AdminAccountSummary): boolean {
  return !!account.invitation && Date.parse(account.invitation.expiresAt) > Date.now();
}

/**
 * 초대 중 계정에 쓸 수 있는 링크가 없거나 만료됐으면 재발급이 필요하다.
 * 최신 발송 시도의 접수를 확인하는 중(pending)이면 곧 링크가 활성화될 수 있으니 기다린다.
 */
export function needsReissue(account: AdminAccountSummary): boolean {
  return account.status === 'invited' && !hasUsableLink(account) && account.invitationDelivery?.status !== 'pending';
}

/** showDelivery: 목록에서는 실패·확인 불가 발송 상태도 함께 보여준다. 상세는 초대 링크 영역에서 따로 보여준다. */
export function AdminStatusBadge({
  account,
  showDelivery = true,
}: {
  account: AdminAccountSummary;
  showDelivery?: boolean;
}) {
  if (account.status === 'active') {
    return (
      <Badge color="green" variant="light">
        활성
      </Badge>
    );
  }
  return (
    <Group gap={6} wrap="nowrap">
      <Badge color="gray" variant="light">
        초대 중
      </Badge>
      {needsReissue(account) ? (
        <Badge color="red" variant="outline" size="sm">
          재발급 필요
        </Badge>
      ) : (
        showDelivery &&
        account.invitationDelivery &&
        account.invitationDelivery.status !== 'accepted' && <DeliveryBadge delivery={account.invitationDelivery} />
      )}
    </Group>
  );
}

/**
 * 상세 화면의 초대 링크 설명.
 * 링크는 메일 발송 접수가 확인돼야 활성화되고, 그때부터 24시간 쓸 수 있다.
 * 최신 시도가 실패·확인 불가여도 이전에 활성화된 링크는 원래 만료 시각까지 쓸 수 있다.
 */
export function invitationText(account: AdminAccountSummary): { text: string; warn: boolean; note?: string } {
  const pending = account.invitationDelivery?.status === 'pending';
  const { invitation } = account;
  if (hasUsableLink(account)) {
    const latestNotActive = account.invitationDelivery && account.invitationDelivery.status !== 'accepted';
    return {
      text: `${formatDateTime(invitation!.issuedAt)} 발급 · ${formatDateTime(invitation!.expiresAt)} 만료`,
      warn: false,
      note: latestNotActive
        ? pending
          ? '새 링크는 발송 접수가 확인되면 활성화되고, 그때 이 링크는 폐기됩니다.'
          : '최근 재발급 링크는 활성화되지 않았습니다. 이 링크는 만료 시각까지 쓸 수 있습니다.'
        : undefined,
    };
  }
  const expired = invitation ? `이전 링크는 ${formatDateTime(invitation.expiresAt)}에 만료됐습니다. ` : '';
  if (pending) {
    return { text: `${expired}메일 발송 접수를 확인하는 중입니다. 접수되면 링크가 활성화됩니다.`, warn: false };
  }
  return {
    text: invitation ? `${expired}재발급이 필요합니다.` : '쓸 수 있는 링크가 없습니다. 재발급이 필요합니다.',
    warn: true,
  };
}

export function RoleBadges({ roleCodes }: { roleCodes: AdminAccountSummary['roleCodes'] }) {
  if (roleCodes.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        역할 없음
      </Text>
    );
  }
  const sorted = [...roleCodes].sort((a, b) => Number(b === 'OWNER') - Number(a === 'OWNER'));
  return (
    <Group gap={6}>
      {sorted.map((role) => (
        <Badge
          key={role}
          size="md"
          variant={role === 'OWNER' ? 'filled' : 'light'}
          color={role === 'OWNER' ? 'dark' : 'brand'}
        >
          {role}
        </Badge>
      ))}
    </Group>
  );
}

const DELIVERY_COLORS: Record<InvitationDelivery['status'], string> = {
  pending: 'brand',
  accepted: 'green',
  failed: 'red',
  unknown: 'amber',
};

/** 초대 메일 발송 상태. accepted는 발송 서비스가 메일을 접수했다는 뜻이다. */
export function DeliveryBadge({ delivery, withTime = false }: { delivery: InvitationDelivery; withTime?: boolean }) {
  return (
    <Group gap={6} wrap="nowrap">
      <Badge color={DELIVERY_COLORS[delivery.status]} variant="light" size="sm">
        메일 {INVITATION_DELIVERY_LABELS[delivery.status]}
      </Badge>
      {withTime && (
        <Text size="xs" c="dimmed">
          {formatDateTime(delivery.updatedAt)}
        </Text>
      )}
    </Group>
  );
}
