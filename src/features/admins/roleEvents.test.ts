import { describe, expect, it } from 'vitest';
import { toRoleEvents } from './roleEvents';

const owner = { id: 'o', email: 'owner@plasurf.test' };

describe('역할 이력 사건', () => {
  it('부여·해제를 사건으로 펼쳐 최신순으로 두고, 해제되지 않은 부여만 현재 보유로 본다', () => {
    const events = toRoleEvents([
      {
        id: 'b',
        roleCode: 'SUPERADMIN',
        grantedAt: '2026-11-12T00:00:00Z',
        grantedBy: owner,
        revokedAt: null,
        revokedBy: null,
      },
      {
        id: 'a',
        roleCode: 'SUPERADMIN',
        grantedAt: '2026-11-01T00:00:00Z',
        grantedBy: null,
        revokedAt: '2026-11-10T00:00:00Z',
        revokedBy: owner,
      },
    ]);
    expect(events.map((e) => [e.kind, e.at.slice(0, 10), e.current])).toEqual([
      ['grant', '2026-11-12', true],
      ['revoke', '2026-11-10', false],
      ['grant', '2026-11-01', false],
    ]);
    expect(events[2]!.by).toBeNull();
  });
});
