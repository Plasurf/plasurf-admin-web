import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Affix,
  Badge,
  Button,
  Code,
  Divider,
  Drawer,
  Group,
  SegmentedControl,
  Stack,
  Switch,
  Text,
  Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconFlask } from '@tabler/icons-react';
import { Link, useLocation } from 'react-router';
import { useClients } from '../clients/ClientProvider';
import {
  MOCK_COMMON_PASSWORDS,
  MOCK_PASSWORD,
  mockTokenPath,
  mockTokenStatus,
  type MockBackend,
  type MockFailureMode,
} from '../clients/mock/mockBackend';
import { sessionQueryKey, useSession } from '../features/auth/session';
import type { ReportTargetType } from '../domain/moderation';
import { adminKeys } from '../lib/queryKeys';
import { endSession, startSession } from '../features/auth/sessionActions';

/**
 * mock 모드 전용 개발 패널. 역할 조합·장애·세션 만료를 바꿔 정책 동작을 확인한다.
 * 실제 API 모드에서는 렌더링하지 않는다.
 */
export function MockScenarioPanel({ backend }: { backend: MockBackend }) {
  const [opened, setOpened] = useState(false);
  const state = useSyncExternalStore(backend.subscribe, backend.getState);
  const queryClient = useQueryClient();
  const location = useLocation();
  // 장소 수정 화면(/places/:id)에 있을 때만 동시 수정 흉내를 보여준다.
  const placeMatch = location.pathname.match(/^\/places\/([^/]+)$/);
  // 조치 작성 화면에서는 다른 관리자가 먼저 처리한 상황을 만들 수 있다.
  const actionParams = location.pathname === '/reports/actions/new' ? new URLSearchParams(location.search) : null;
  const actionTarget =
    actionParams?.get('targetType') && actionParams.get('targetId')
      ? { type: actionParams.get('targetType') as ReportTargetType, id: actionParams.get('targetId')! }
      : null;
  const editingPlaceId = placeMatch && placeMatch[1] !== 'new' ? placeMatch[1] : null;
  const { auth } = useClients();
  const session = useSession().data;

  const refreshSession = () => queryClient.invalidateQueries({ queryKey: sessionQueryKey });
  // 패널에서 계정을 바꾸면 관리자 화면도 최신 상태로 다시 읽는다.
  const refreshAdmins = () => queryClient.invalidateQueries({ queryKey: adminKeys.all });

  const quickLogin = async (email: string) => {
    try {
      const next = await auth.login({ email, password: MOCK_PASSWORD });
      startSession(queryClient, next);
      setOpened(false);
    } catch (error) {
      notifications.show({ color: 'red', message: `빠른 로그인 실패: ${(error as Error).message}` });
    }
  };

  const lockedThrottles = Object.entries(state.throttles);
  const emails = state.outbox
    .map((email) => ({ email, token: state.tokens.find((t) => t.id === email.tokenId) }))
    .filter(
      (entry): entry is { email: (typeof state.outbox)[number]; token: (typeof state.tokens)[number] } => !!entry.token,
    )
    .reverse();

  return (
    <>
      <Affix position={{ bottom: 16, right: 16 }}>
        <Button leftSection={<IconFlask size={16} />} color="grape" variant="filled" onClick={() => setOpened(true)}>
          Mock
        </Button>
      </Affix>

      <Drawer opened={opened} onClose={() => setOpened(false)} position="right" title="Mock 시나리오" size="md">
        <Stack gap="lg">
          <Section title="현재 세션">
            <Text size="sm">{session ? session.admin.email : '로그인하지 않음'}</Text>
            <Button
              size="xs"
              variant="light"
              color="amber"
              disabled={!session}
              onClick={() => {
                backend.dev.expireCurrentSession();
                void refreshSession();
              }}
            >
              세션 강제 만료
            </Button>
          </Section>

          {editingPlaceId && (
            <Section title="지금 보는 장소">
              <Text size="xs" c="dimmed">
                다른 관리자가 먼저 고친 상황을 만듭니다(이름·상세 위치·레이블 변경, 버전 증가). 이 화면에서 저장하면
                충돌 비교 화면이 뜹니다.
              </Text>
              <Button
                size="xs"
                variant="light"
                onClick={() => {
                  backend.dev.simulateConcurrentPlaceEdit(editingPlaceId);
                  notifications.show({ message: '다른 관리자가 이 장소를 수정했습니다(mock).' });
                }}
              >
                다른 관리자가 이 장소를 수정
              </Button>
            </Section>
          )}

          {actionTarget && (
            <Section title="지금 보는 조치 대상">
              <Text size="xs" c="dimmed">
                다른 관리자가 먼저 이 대상을 처리한 상황을 만듭니다(제한 중이면 해제, 아니면 제한). 이 화면에서 저장하면
                상태 충돌 안내가 뜹니다.
              </Text>
              <Button
                size="xs"
                variant="light"
                onClick={() => {
                  backend.dev.simulateConcurrentModeration(actionTarget.type, actionTarget.id);
                  notifications.show({ message: '다른 관리자가 이 대상을 처리했습니다(mock).' });
                }}
              >
                다른 관리자가 이 대상을 처리
              </Button>
            </Section>
          )}

          <Section title="계정">
            <Text size="xs" c="dimmed">
              공통 비밀번호 <Code>{MOCK_PASSWORD}</Code>
            </Text>
            {state.admins.map((admin) => (
              <Stack key={admin.id} gap={6} p="sm" w="100%" bd="1px solid var(--mantine-color-gray-3)" bdrs="md">
                <Group justify="space-between" wrap="nowrap">
                  <Text size="sm" fw={500} truncate>
                    {admin.email}
                  </Text>
                  <Button size="compact-xs" variant="light" onClick={() => void quickLogin(admin.email)}>
                    로그인
                  </Button>
                </Group>
                <Group gap={6}>
                  {admin.status === 'INVITED' && (
                    <>
                      <Badge size="xs" color="gray">
                        INVITED
                      </Badge>
                      <Button
                        size="compact-xs"
                        variant="subtle"
                        onClick={() => {
                          backend.dev.reissueInvitation(admin.id);
                          void refreshAdmins();
                        }}
                      >
                        초대 링크 재발급
                      </Button>
                    </>
                  )}
                  {admin.roleCodes.includes('OWNER') && (
                    <Badge size="xs" color="dark">
                      OWNER
                    </Badge>
                  )}
                  <Switch
                    size="xs"
                    label="SUPERADMIN"
                    checked={admin.roleCodes.includes('SUPERADMIN')}
                    onChange={(event) => {
                      backend.dev.setRole(admin.id, 'SUPERADMIN', event.currentTarget.checked);
                      void refreshSession();
                      void refreshAdmins();
                    }}
                  />
                </Group>
              </Stack>
            ))}
          </Section>

          <Section title="메일함">
            <Text size="xs" c="dimmed">
              실제로 발송되지 않는 초대·재설정 메일입니다. 흔한 비밀번호 예: <Code>{MOCK_COMMON_PASSWORDS[0]}</Code>
            </Text>
            {emails.length === 0 ? (
              <Text size="sm">받은 메일 없음</Text>
            ) : (
              emails.map(({ email, token }) => {
                const status = mockTokenStatus(token);
                return (
                  <Stack key={email.id} gap={4} p="sm" w="100%" bd="1px solid var(--mantine-color-gray-3)" bdrs="md">
                    <Group justify="space-between" wrap="nowrap">
                      <Text size="sm" fw={500} truncate>
                        {token.purpose === 'INVITATION' ? '관리자 초대' : '비밀번호 재설정'} · {email.to}
                      </Text>
                      <Badge size="xs" color={status === '유효' ? 'green' : 'gray'}>
                        {status}
                      </Badge>
                    </Group>
                    <Text size="xs" c="dimmed">
                      {new Date(email.sentAt).toLocaleString()} 발송 ·{' '}
                      {token.expiresAt
                        ? `${new Date(token.expiresAt).toLocaleString()} 만료`
                        : '접수 확인 전(링크 비활성)'}
                    </Text>
                    <Group gap={6}>
                      <Button
                        size="compact-xs"
                        variant="light"
                        component={Link}
                        to={mockTokenPath(token)}
                        onClick={() => setOpened(false)}
                      >
                        링크 열기
                      </Button>
                      {status === '유효' && (
                        <Button
                          size="compact-xs"
                          variant="subtle"
                          color="amber"
                          onClick={() => backend.dev.expireToken(token.id)}
                        >
                          만료시키기
                        </Button>
                      )}
                    </Group>
                  </Stack>
                );
              })
            )}
          </Section>

          <Section title="장애 주입">
            <SegmentedControl
              size="xs"
              value={state.failureMode}
              onChange={(value) => backend.dev.setFailureMode(value as MockFailureMode)}
              data={[
                { value: 'none', label: '정상' },
                { value: 'unavailable', label: '모든 요청 503' },
              ]}
            />
            <Switch
              size="xs"
              label="리버스 지오코딩 실패 (장소 저장 시 행정구역 미확인)"
              checked={state.geocodingFailure}
              onChange={(event) => backend.dev.setGeocodingFailure(event.currentTarget.checked)}
            />
            <Text size="xs" c="dimmed">
              이메일 발송 결과 (초대 메일은 잠시 접수 대기 후 이 결과가 됩니다)
            </Text>
            <SegmentedControl
              size="xs"
              value={state.emailDeliveryOutcome}
              onChange={(value) => backend.dev.setEmailDeliveryOutcome(value as typeof state.emailDeliveryOutcome)}
              data={[
                { value: 'accepted', label: '접수' },
                { value: 'failed', label: '실패' },
                { value: 'unknown', label: '확인 불가' },
              ]}
            />
            <Switch
              size="xs"
              label="사진 변환 실패 (장소 사진 업로드 거절)"
              checked={state.photoProcessingFailure}
              onChange={(event) => backend.dev.setPhotoProcessingFailure(event.currentTarget.checked)}
            />
            <Switch
              size="xs"
              label="사진 처리 지연 (켜 두는 동안 처리가 끝나지 않음)"
              checked={state.photoProcessingStalled}
              onChange={(event) => backend.dev.setPhotoProcessingStalled(event.currentTarget.checked)}
            />
          </Section>

          <Section title="로그인 시도 제한">
            <Text size="xs" c="dimmed">
              15분 안에 이메일 기준 5회 실패하면 5분(최대 30분), 이 브라우저(접속 출처) 기준 20회 실패하면 15분(최대
              1시간) 차단. 반복 차단마다 두 배.
            </Text>
            {lockedThrottles.length === 0 ? (
              <Text size="sm">실패 기록 없음</Text>
            ) : (
              lockedThrottles.map(([key, throttle]) => (
                <Text key={key} size="sm">
                  {key === 'source' ? '접속 출처(이 브라우저)' : key.replace(/^account:/, '')} · 실패{' '}
                  {throttle.failureCount}회 · 차단 {throttle.penaltyLevel}번
                  {throttle.blockedUntil && throttle.blockedUntil > Date.now()
                    ? ` · ${new Date(throttle.blockedUntil).toLocaleTimeString()}까지 제한`
                    : ''}
                </Text>
              ))
            )}
            <Button
              size="xs"
              variant="light"
              onClick={backend.dev.resetThrottles}
              disabled={lockedThrottles.length === 0}
            >
              제한 초기화
            </Button>
          </Section>

          <Divider />
          <Button
            size="xs"
            color="red"
            variant="subtle"
            onClick={() => {
              backend.dev.reset();
              // 초기화로 세션도 사라진다. 만료가 아니므로 안내 없이 로그인 화면으로 보낸다.
              endSession(queryClient, 'logout');
            }}
          >
            Mock 데이터 초기화
          </Button>
        </Stack>
      </Drawer>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack gap="xs" align="flex-start">
      <Title order={3} size="h6">
        {title}
      </Title>
      {children}
    </Stack>
  );
}
