import { describe, expect, it } from 'vitest';
import { hasPermission } from './permissions';

describe('hasPermission', () => {
  it('OWNER만 가진 관리자는 관리자 관리만 할 수 있다', () => {
    expect(hasPermission(['OWNER'], 'admins:manage')).toBe(true);
    expect(hasPermission(['OWNER'], 'reports:read')).toBe(false);
    expect(hasPermission(['OWNER'], 'places:manage')).toBe(false);
  });

  it('역할별 권한은 합산한다', () => {
    expect(hasPermission(['OWNER', 'SUPERADMIN'], 'places:manage')).toBe(true);
  });

  it('역할이 없으면 권한도 없다', () => {
    expect(hasPermission([], 'admins:manage')).toBe(false);
  });
});
