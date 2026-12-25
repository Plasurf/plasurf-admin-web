import { useLayoutEffect } from 'react';

/**
 * 화면이 열려 있는 동안 문서의 Referrer 정책을 바꾸고, 닫히면 되돌린다.
 * index.html의 기본값은 카카오 지도 도메인 확인 때문에 strict-origin이다. 초대·재설정 링크 화면은
 * 명세(infrastructure/deployment.md)대로 no-referrer여야 하는데, 문서 안의 meta가 서버 헤더보다 나중에 적용되므로
 * 그 화면에서는 meta도 no-referrer로 바꾼다. 링크 화면은 외부 요청을 하지 않아 마운트 전 구간은 문제되지 않는다.
 */
export function useReferrerPolicy(policy: ReferrerPolicy) {
  useLayoutEffect(() => {
    let meta = document.querySelector<HTMLMetaElement>('meta[name="referrer"]');
    const created = !meta;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'referrer';
      document.head.appendChild(meta);
    }
    const previous = meta.content;
    meta.content = policy;
    return () => {
      if (created) meta.remove();
      else meta.content = previous;
    };
  }, [policy]);
}
