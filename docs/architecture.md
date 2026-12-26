# 구조

코드 배치, 계층과 의존 방향, 서버 구현을 고르는 방식을 정리한다. 실행 방법은 [개발 가이드](development.md)에 있다.

## 계층

```
화면(features, app, components)
   │  useClients()
   ▼
포트(src/clients/ports)  ── 화면이 기대는 인터페이스 AdminClients
   │
   ├─ mock 구현(src/clients/mock)  ── 브라우저 안의 가짜 서버, localStorage에 상태 보존
   └─ http 구현(src/clients/http)  ── 같은 출처의 관리 API(/api/v1, plasurf-admin-api)
```

- 화면은 `useClients()`(`src/clients/ClientProvider.tsx`)로 받은 포트만 부른다. `clients/mock`이나 `clients/http`를 직접 가져오지 않는다.
- 포트의 타입은 `src/domain`과 `src/clients/ports`에 직접 쓴다. OpenAPI로 생성하지 않는다. [ADR 0001](decisions/0001-no-openapi-codegen.md)
- 두 구현은 같은 계약을 따른다. mock도 상태 코드, 오류 코드(`ApiError`), 페이지·커서, 정렬을 관리 API와 같게 낸다. [ADR 0002](decisions/0002-mock-and-http-behind-ports.md)
- 오류는 두 구현 모두 `src/clients/errors.ts`의 `ApiError`(`status`, `code`, `fieldErrors`, `requestId`, `retryAfterSeconds`, `details`)로 던진다. 화면은 상태와 코드로 분기하고 서버 `message`는 쓰지 않는다.

## 구현 고르기

`src/clients/index.ts`의 `loadClients()`가 `VITE_API_MODE`로 구현을 고르고, `main.tsx`가 그 결과로 `ClientProvider`를 만든다.

| 값 | 구현 | 개발 패널 |
|---|---|---|
| `mock`(기본) | `src/dev/mockSetup.tsx`가 mock 백엔드와 패널을 만든다 | 있음(오른쪽 아래 **Mock**) |
| `http` | `createHttpClients('/api/v1')` | 없음 |

- 조건을 `import.meta.env.VITE_API_MODE`와 직접 비교하고 mock을 동적 `import()`로 불러온다. 그래서 http 빌드에서는 mock 코드(가짜 서버, 시드, 개발 패널)가 번들에서 빠진다. CI가 http 번들에 mock 표지가 없는지 검사한다(`.github/scripts/check-http-bundle.sh`).
- mock 전용 화면 요소(개발 패널, 헤더의 `MOCK` 배지)는 `useDevPanel()`이나 `apiMode`로만 켠다. mock 모듈을 화면에서 가져오지 않는다.

## 디렉터리

```
src/
  main.tsx           loadClients() → ClientProvider → 라우터
  domain/            도메인 타입과 규칙: 권한, 공통 입력 기준(text), 비밀번호, 이미지, 보관 기한, 장소·분류·신고
  clients/
    ports/           화면이 기대는 인터페이스 (AdminClients: auth·adminAccounts·dashboard·places·moderation·taxonomy)
    mock/            메모리 백엔드: store(상태) + authApi·adminsApi·placesApi·taxonomyApi·moderationApi, 시드, 지오코딩·이미지 처리 흉내
                     인증 공통 규칙은 authSession(세션 확인·권한)·authTokens(링크·초대 발송)·adminRoles(역할 이력)·loginThrottle(로그인 실패 제한)
    http/            관리 API 구현: request(요청·공통 오류 → ApiError), httpClients(경로·쿼리·본문)
    errors.ts        공통 오류 계약을 본뜬 ApiError
    index.ts         VITE_API_MODE에 따라 구현을 고른다
    ClientProvider.tsx  useClients(), useDevPanel()
  features/auth/     세션 조회·만료 처리, 라우트 가드, 로그인·로그아웃, 재설정·초대 수락
  features/home/     홈 운영 요약
  features/places/   장소 검색·등록·수정, 카카오 지도 위치 선택, 사진
  features/taxonomy/ 카테고리·레이블 관리
  features/admins/   관리자 목록·초대, 상세(초대 링크 재발급·역할 부여/해제·권한 요약)
  features/moderation/ 대상별 신고·신고 내용·신고 대상·조치 작성·적용 중인 제한
  components/        공용 UI (페이지 헤더, 조회 상태, 이탈 확인, 서버 필드 오류 매핑)
  lib/               쿼리 키, 페이지 이어 읽기, 카카오 지도 로더 등 기능에 묶이지 않는 도구
  app/               라우터, 레이아웃, 메뉴, 권한 가드, 상태 화면, QueryClient
  dev/               mock 설정(mockSetup)과 mock 전용 개발 패널
e2e/                 Playwright 흐름 테스트 (mock 모드 빌드)
deploy/              운영 이미지의 nginx 설정 (Dockerfile은 루트, docs/deploy.md)
scripts/             README 예시 화면 캡처
```

기능 폴더 하나에는 화면 컴포넌트, 그 기능의 쿼리·변경 훅(`queries.ts`), 순수 규칙(`*.ts`와 같은 이름의 `*.test.ts`)을 둔다. 다른 기능의 내부 모듈을 가져다 쓰지 않는다. 여러 기능이 함께 쓰는 것은 `domain/`, `components/`, `lib/`로 올린다.

## 서버 상태

- 서버 상태는 TanStack Query로 다룬다. 쿼리 키는 `src/lib/queryKeys.ts` 한곳에 둔다. 한 기능의 변경이 다른 기능의 캐시를 무효화할 때(장소 저장 → 분류 사용 수, 홈 숫자) 기능끼리 서로의 쿼리 모듈을 가져오지 않기 위해서다.
- `src/app/queryClient.ts`가 공통 오류를 처리한다.
  - 어떤 요청이든 `401`이면 세션을 끝내고 로그인 화면으로 보낸다. 로그인 뒤 원래 경로로 돌아온다. 401을 직접 처리하는 변경(로그인 등)은 `meta.skipSessionExpiry`로 뺀다.
  - `400 INVALID_CURSOR`면 커서를 버리고 첫 페이지부터 다시 읽는다.
  - 4xx는 다시 시도하지 않는다.
- 세션 시작·종료는 `features/auth/sessionActions.ts`에 모은다. 세션이 끝나면 이전 관리자의 캐시를 모두 지운다.

## 입력 검사

- 폼은 react-hook-form과 zod로 검사한다. 공통 기준(앞뒤 공백, NFC, 저장할 수 없는 문자)은 `domain/text.ts`에 있다.
- 서버의 `fieldErrors`는 `components/formErrors.ts`가 폼 필드 오류로 옮긴다. 화면 문구는 코드로 고른다.

## 바꿀 때

- 계층이나 디렉터리 역할을 바꾸면 이 문서를 같은 PR에서 고친다.
- 되돌리기 어렵거나 이유를 남길 만한 결정은 [decisions/](decisions/)에 다음 번호로 기록한다.
