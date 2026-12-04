import type { ReactNode } from 'react';
import { Alert } from '@mantine/core';
import { IconAlertCircle, IconCircleCheck, IconClockHour4, IconInfoCircle, IconLock } from '@tabler/icons-react';

const TONES = {
  error: { color: 'red', icon: <IconAlertCircle /> },
  warning: { color: 'amber', icon: <IconClockHour4 /> },
  info: { color: 'brand', icon: <IconInfoCircle /> },
  success: { color: 'green', icon: <IconCircleCheck /> },
  session: { color: 'brand', icon: <IconLock /> },
} as const;

export type AuthNoticeTone = keyof typeof TONES;

export function AuthNotice({ tone, title, children }: { tone: AuthNoticeTone; title?: string; children: ReactNode }) {
  const { color, icon } = TONES[tone];
  return (
    <Alert color={color} icon={icon} title={title} role={tone === 'error' ? 'alert' : 'status'}>
      {children}
    </Alert>
  );
}

/** 공통 오류(429·503·기타)의 안내 문구 */
export function genericErrorMessage(status: number | undefined): string {
  if (status === 429) return '요청이 많아 잠시 제한되었습니다. 잠시 후 다시 시도해 주세요.';
  return '일시적인 문제로 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
}
