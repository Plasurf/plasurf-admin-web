import { Link } from 'react-router';
import { Anchor, Stack, Text } from '@mantine/core';
import { useClients } from '../../clients/ClientProvider';
import { AuthNotice } from './AuthNotice';
import { TokenPasswordPage } from './TokenPasswordPage';

export function InvitationAcceptPage() {
  const { auth } = useClients();
  return (
    <TokenPasswordPage
      title="관리자 초대 수락"
      purpose="invitation"
      intro="Plasurf 관리자 콘솔에 초대되었습니다. 사용할 비밀번호를 설정하면 계정이 활성화됩니다."
      submitLabel="비밀번호 설정하고 활성화"
      submit={(input) => auth.acceptInvitation(input)}
      doneReason="activated"
      invalidLink={
        <Stack gap="md">
          <AuthNotice tone="error" title="사용할 수 없는 초대 링크입니다">
            링크가 만료되었거나 이미 사용되었거나, 더 이상 유효하지 않은 초대입니다.
          </AuthNotice>
          <Text size="sm" c="dimmed">
            초대한 관리자나 다른 관리자에게 초대 링크 재발급을 요청해 주세요. 이미 비밀번호를 설정했다면 바로 로그인할
            수 있습니다.
          </Text>
          <Anchor component={Link} to="/login" size="sm" ta="center">
            로그인으로 이동
          </Anchor>
        </Stack>
      }
    />
  );
}
