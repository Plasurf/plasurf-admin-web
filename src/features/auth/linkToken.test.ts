import { describe, expect, it } from 'vitest';
import { hasLinkToken, readLinkToken, stripLinkToken } from './linkToken';

describe('readLinkToken', () => {
  it('프래그먼트의 토큰을 읽는다', () => {
    expect(readLinkToken({ search: '', hash: '#token=abc' })).toBe('abc');
  });

  it('프래그먼트가 없으면 기존 쿼리 형식을 읽는다', () => {
    expect(readLinkToken({ search: '?token=old', hash: '' })).toBe('old');
  });

  it('둘 다 있으면 프래그먼트를 우선한다', () => {
    expect(readLinkToken({ search: '?token=old', hash: '#token=new' })).toBe('new');
  });

  it('빈 토큰은 토큰 없음으로 본다', () => {
    expect(readLinkToken({ search: '?token=', hash: '#token=' })).toBeNull();
    expect(readLinkToken({ search: '', hash: '' })).toBeNull();
  });

  it('인코딩된 토큰을 풀어 읽는다', () => {
    expect(readLinkToken({ search: '', hash: `#token=${encodeURIComponent('a+b/c=')}` })).toBe('a+b/c=');
  });
});

describe('stripLinkToken', () => {
  it('토큰만 지우고 다른 값은 남긴다', () => {
    expect(stripLinkToken({ search: '?token=old&from=mail', hash: '#token=new' })).toEqual({
      search: '?from=mail',
      hash: '',
    });
  });

  it('토큰 키가 있으면 빈 값이어도 지울 대상으로 본다', () => {
    expect(hasLinkToken({ search: '', hash: '#token=' })).toBe(true);
    expect(hasLinkToken({ search: '?from=mail', hash: '' })).toBe(false);
  });
});
