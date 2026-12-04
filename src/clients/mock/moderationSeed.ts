import type {
  MockContentRecord,
  MockMemberProfile,
  MockModerationAction,
  MockReport,
  MockReportSnapshot,
  MockState,
} from './store';

/**
 * 신고·조치 mock 데이터. 모두 가상의 회원과 콘텐츠다.
 * 신고자 프로필 일부는 회원 웹(plasurf-web) mock의 가상 프로필 이름을 따랐다.
 */

const OWNER_ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const SUPER_ADMIN_ID = '00000000-0000-4000-8000-000000000002';
const place = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const id = (prefix: string, n: number) => `${prefix}-0000-4000-8000-${String(n).padStart(12, '0')}`;

const P = {
  slow: id('30000000', 1),
  jiyoon: id('30000000', 2),
  min: id('30000000', 3),
  soom: id('30000000', 4),
  minWeekend: id('30000000', 5),
  spam: id('30000000', 6),
  fake: id('30000000', 7),
  rude: id('30000000', 8),
};

const C = {
  spamPost: id('31000000', 1),
  okPost: id('31000000', 2),
  // 오래전에 신고된 게시글: 보관 기한 임박 사례
  oldPost: id('31000000', 3),
  rudeReview: id('32000000', 1),
  spamReview: id('32000000', 2),
};

/** 증빙 사진 자리표시(작은 SVG). 실제로는 신고 당시 사진 사본이다. */
function evidencePhoto(label: string, hue: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320"><rect width="100%" height="100%" fill="hsl(${hue},45%,82%)"/><text x="50%" y="50%" font-family="sans-serif" font-size="22" text-anchor="middle" dominant-baseline="middle" fill="hsl(${hue},40%,28%)">${label}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function seedModeration(
  now: number,
): Pick<MockState, 'members' | 'contents' | 'snapshots' | 'reports' | 'moderationActions'> {
  const at = (daysAgo: number, hours = 0) => new Date(now - daysAgo * 86_400_000 - hours * 3_600_000).toISOString();

  const member = (
    key: keyof typeof P,
    accountId: string,
    username: string,
    nickname: string | null,
    bio: string | null,
    version = 1,
  ): MockMemberProfile => ({ id: P[key], accountId, username, nickname, bio, version, deleted: false });

  const members: MockMemberProfile[] = [
    member('slow', 'acct-a', 'slow.surfer', '서퍼', '천천히 걷고 오래 머무는 곳을 기록해요.'),
    member('jiyoon', 'acct-b', 'jiyoon.zip', '지윤', null),
    member('min', 'acct-c', 'min.seoul', '민수', '서울 동쪽 카페 지도'),
    member('soom', 'acct-d', 'soom.days', null, null),
    // 민수의 두 번째 프로필(같은 계정) → 고유 신고 계정 수에는 한 번만 들어간다.
    member('minWeekend', 'acct-c', 'min.weekend', '주말민수', null),
    member('spam', 'acct-e', 'daily.deal', '오늘의특가', '★ 성수 맛집 쿠폰 매일 배포 ★ 링크는 프로필에서', 2),
    member(
      'fake',
      'acct-f',
      'plasurf.official',
      '플라서프 공식',
      '플라서프 공식 계정입니다. 이벤트 당첨 안내는 DM으로 드려요.',
    ),
    member('rude', 'acct-g', 'angry.foodie', '까칠미식가', null),
  ];

  const contents: MockContentRecord[] = [
    {
      type: 'post',
      id: C.spamPost,
      ownerProfileId: P.spam,
      placeId: place(2),
      text: '오늘만 반값! 프로필 링크에서 쿠폰 받아가세요 🎁',
      rating: null,
      version: 2,
      deleted: false,
    },
    {
      type: 'post',
      id: C.okPost,
      ownerProfileId: P.slow,
      placeId: place(5),
      text: '주말 서울숲 산책. 은행나무가 한창이에요.',
      rating: null,
      version: 1,
      deleted: false,
    },
    {
      type: 'review',
      id: C.rudeReview,
      ownerProfileId: P.rude,
      placeId: place(11),
      text: '음식은 그럭저럭. 직원들 일 처리가 엉망이라 다시는 안 갑니다.',
      rating: 1,
      version: 2,
      deleted: false,
    },
    {
      type: 'review',
      id: C.spamReview,
      ownerProfileId: P.spam,
      placeId: place(9),
      text: '여기 최고! 할인코드 DEAL50 입력하면 50% 할인',
      rating: 5,
      version: 1,
      deleted: false,
    },
    {
      type: 'post',
      id: C.oldPost,
      ownerProfileId: P.minWeekend,
      placeId: place(7),
      text: '주말 플리마켓 참가자 모집합니다. 참가비는 계좌로 보내 주세요.',
      rating: null,
      version: 1,
      deleted: false,
    },
  ];

  const S = (n: number) => id('33000000', n);
  const snapshots: MockReportSnapshot[] = [
    {
      id: S(1),
      targetType: 'profile',
      targetId: P.spam,
      version: 1,
      capturedAt: at(12),
      content: {
        username: 'daily.deal',
        nickname: '오늘의특가',
        bio: '성수 맛집 체험단 모집 중! 관심 있으면 DM 주세요',
      },
      photos: [],
    },
    {
      id: S(2),
      targetType: 'profile',
      targetId: P.spam,
      version: 2,
      capturedAt: at(5),
      content: {
        username: 'daily.deal',
        nickname: '오늘의특가',
        bio: '★ 성수 맛집 쿠폰 매일 배포 ★ 링크는 프로필에서',
      },
      photos: [],
    },
    {
      id: S(3),
      targetType: 'post',
      targetId: C.spamPost,
      version: 1,
      capturedAt: at(9),
      content: { placeId: place(2), text: '체험단 모집 중. DM 주시면 쿠폰 드려요' },
      photos: [{ id: id('34000000', 1), url: evidencePhoto('증빙 사진 1 · 쿠폰 이미지', 30) }],
    },
    {
      id: S(4),
      targetType: 'post',
      targetId: C.spamPost,
      version: 2,
      capturedAt: at(3),
      content: { placeId: place(2), text: '오늘만 반값! 프로필 링크에서 쿠폰 받아가세요 🎁' },
      photos: [],
    },
    {
      id: S(5),
      targetType: 'review',
      targetId: C.spamReview,
      version: 1,
      capturedAt: at(4),
      content: { placeId: place(9), rating: 5, text: '여기 최고! 할인코드 DEAL50 입력하면 50% 할인' },
      photos: [
        { id: id('34000000', 2), url: evidencePhoto('증빙 사진 1 · 할인코드', 200) },
        { id: id('34000000', 3), url: evidencePhoto('증빙 사진 2 · 메뉴판', 140) },
      ],
    },
    {
      id: S(6),
      targetType: 'profile',
      targetId: P.fake,
      version: 1,
      capturedAt: at(1, 5),
      content: {
        username: 'plasurf.official',
        nickname: '플라서프 공식',
        bio: '플라서프 공식 계정입니다. 이벤트 당첨 안내는 DM으로 드려요.',
      },
      photos: [],
    },
    {
      id: S(7),
      targetType: 'review',
      targetId: C.rudeReview,
      version: 1,
      capturedAt: at(11),
      content: { placeId: place(11), rating: 1, text: '직원들 수준이 바닥. 저런 사람들 데리고 장사하는 게 신기함' },
      photos: [],
    },
    {
      id: S(8),
      targetType: 'post',
      targetId: C.okPost,
      version: 1,
      capturedAt: at(0, 6),
      content: { placeId: place(5), text: '주말 서울숲 산책. 은행나무가 한창이에요.' },
      photos: [{ id: id('34000000', 4), url: evidencePhoto('증빙 사진 1 · 산책길', 90) }],
    },
    {
      id: S(9),
      targetType: 'post',
      targetId: C.oldPost,
      version: 1,
      capturedAt: at(86),
      content: { placeId: place(7), text: '주말 플리마켓 참가자 모집합니다. 참가비는 계좌로 보내 주세요.' },
      photos: [],
    },
  ];

  const R = (n: number) => id('35000000', n);
  const report = (
    n: number,
    snapshot: number,
    reporter: keyof typeof P,
    owner: keyof typeof P,
    reason: MockReport['reason'],
    createdAt: string,
    description: string | null = null,
  ): MockReport => ({
    id: R(n),
    snapshotId: S(snapshot),
    reporterProfileId: P[reporter],
    ownerProfileIdAtReport: P[owner],
    reason,
    description,
    createdAt,
  });

  const reports: MockReport[] = [
    report(1, 1, 'slow', 'spam', 'spam', at(12)),
    report(2, 1, 'jiyoon', 'spam', 'spam', at(11, 3), '체험단이라며 DM으로 개인정보를 물어봐요.'),
    report(3, 2, 'min', 'spam', 'spam', at(5)),
    report(4, 2, 'minWeekend', 'spam', 'spam', at(4, 20)),
    report(5, 3, 'soom', 'spam', 'spam', at(9)),
    report(6, 4, 'jiyoon', 'spam', 'spam', at(3), '쿠폰 링크로 외부 사이트 가입을 유도합니다.'),
    report(7, 5, 'slow', 'spam', 'spam', at(4)),
    report(8, 6, 'jiyoon', 'fake', 'impersonation', at(1, 5), '공식 계정인 척 DM으로 당첨 안내를 보내요.'),
    report(9, 6, 'min', 'fake', 'impersonation', at(1, 2)),
    report(10, 6, 'soom', 'fake', 'impersonation', at(0, 20)),
    report(11, 7, 'min', 'rude', 'harassment', at(11), '직원을 비하하는 표현이 있어요.'),
    report(12, 7, 'slow', 'rude', 'harassment', at(10, 12)),
    report(13, 8, 'rude', 'slow', 'other', at(0, 6), '광고 같아요.'),
    // 보관 기한(접수 후 90일)이 임박한 신고
    report(14, 9, 'jiyoon', 'minWeekend', 'spam', at(86), '참가비를 개인 계좌로 받는 게 이상해요.'),
    report(15, 9, 'soom', 'minWeekend', 'other', at(80)),
  ];

  const A = (n: number) => id('36000000', n);
  const moderationActions: MockModerationAction[] = [
    // 광고 계정: 프로필 신고와 그 프로필이 쓴 게시글 신고를 근거로 제한 중
    {
      id: A(1),
      targetType: 'profile',
      targetId: P.spam,
      actionType: 'restrictVisibility',
      reason: '광고 목적 계정. 프로필 소개와 작성 게시글에서 외부 쿠폰 링크를 반복 홍보함.',
      reportIds: [R(1), R(3), R(5)],
      reversesActionId: null,
      actorAdminId: SUPER_ADMIN_ID,
      createdAt: at(2),
      endedAt: null,
    },
    // 비하 리뷰: 제한 후 재검토로 해제
    {
      id: A(2),
      targetType: 'review',
      targetId: C.rudeReview,
      actionType: 'restrictVisibility',
      reason: '직원을 비하하는 표현.',
      reportIds: [R(11)],
      reversesActionId: null,
      actorAdminId: SUPER_ADMIN_ID,
      createdAt: at(10),
      endedAt: at(8),
    },
    {
      id: A(3),
      targetType: 'review',
      targetId: C.rudeReview,
      actionType: 'releaseVisibility',
      reason: '작성자가 표현을 수정함(버전 2). 재검토 결과 현재 내용은 운영 기준 위반 아님.',
      reportIds: [],
      reversesActionId: A(2),
      actorAdminId: OWNER_ADMIN_ID,
      createdAt: at(8),
      endedAt: null,
    },
  ];

  return { members, contents, snapshots, reports, moderationActions };
}
