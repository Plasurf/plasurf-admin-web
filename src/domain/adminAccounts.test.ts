import { describe, expect, it } from 'vitest';
import { roleChangeDenial } from './adminAccounts';

const owner = { id: 'o', roleCodes: ['OWNER', 'SUPERADMIN'] as const };
const ownerOnly = { id: 'oo', roleCodes: ['OWNER'] as const };
const superA = { id: 'a', roleCodes: ['SUPERADMIN'] as const };
const superB = { id: 'b', roleCodes: ['SUPERADMIN'] as const };
const none = { id: 'n', roleCodes: [] as const };

describe('roleChangeDenial', () => {
  it('OWNER는 자신을 포함해 SUPERADMIN을 부여·해제한다', () => {
    expect(roleChangeDenial(owner, superA, 'SUPERADMIN')).toBeNull();
    expect(roleChangeDenial(owner, owner, 'SUPERADMIN')).toBeNull();
    expect(roleChangeDenial(ownerOnly, ownerOnly, 'SUPERADMIN')).toBeNull();
  });

  it('SUPERADMIN은 다른 SUPERADMIN만 관리한다', () => {
    expect(roleChangeDenial(superA, superB, 'SUPERADMIN')).toBeNull();
    expect(roleChangeDenial(superA, none, 'SUPERADMIN')).toBeNull();
    expect(roleChangeDenial(superA, superA, 'SUPERADMIN')).toBe('SELF');
  });

  it('OWNER 보유 계정은 SUPERADMIN의 관리 대상이 아니다', () => {
    expect(roleChangeDenial(superA, owner, 'SUPERADMIN')).toBe('OWNER_PROTECTED');
    expect(roleChangeDenial(superA, ownerOnly, 'SUPERADMIN')).toBe('OWNER_PROTECTED');
  });

  it('OWNER 역할은 누구도 일반 기능으로 바꾸지 않는다', () => {
    expect(roleChangeDenial(owner, superA, 'OWNER')).toBe('OWNER_ROLE');
  });

  it('관리 권한이 없으면 거절', () => {
    expect(roleChangeDenial(none, superA, 'SUPERADMIN')).toBe('NO_PERMISSION');
  });
});
