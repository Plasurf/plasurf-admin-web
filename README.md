# plasurf-admin-web

Plasurf 관리자 콘솔 프로토타입. 기능과 정책은 [plasurf-docs](../plasurf-docs)의 정책·데이터 모델·관리자 API 초안을 따르며, 화면을 만들면서 하나씩 확정한다.

API가 정해지지 않았으므로 화면은 클라이언트 인터페이스에만 의존하고, 지금은 정책 규칙을 흉내 내는 mock 구현을 쓴다.

## 실행

```sh
pnpm install
pnpm dev        # http://localhost:5174
pnpm test       # 단위 테스트 (Vitest)
pnpm test:e2e   # E2E (Playwright, 설치된 Google Chrome 사용. 빌드 후 5180 포트에서 띄움)
pnpm typecheck
pnpm format     # Prettier
pnpm build
```

환경 변수는 [.env.example](.env.example) 참고. `VITE_APP_ENV`는 헤더의 환경 배지를 정한다.

장소 좌표를 지도에서 고르려면 `.env.local`에 `VITE_KAKAO_MAP_APP_KEY`(카카오 JavaScript 키)를 넣고, 카카오 개발자 콘솔의 사이트 도메인에 `http://localhost:5174`를 등록한다. 키가 없으면 좌표를 직접 입력한다.

## Mock 계정

공통 비밀번호 `plasurf admin 2026`

| 이메일 | 상태 | 역할 |
|---|---|---|
| owner@plasurf.test | ACTIVE | OWNER, SUPERADMIN |
| super@plasurf.test | ACTIVE | SUPERADMIN |
| invited@plasurf.test | INVITED | SUPERADMIN (super@가 초대. 초대 수락 전에는 로그인 불가) |

화면 오른쪽 아래 **Mock** 버튼으로 다음을 할 수 있다. mock 상태는 브라우저 localStorage에 보존된다.

- 빠른 로그인, SUPERADMIN 역할 전환, 초대 링크 재발급(OWNER 이름으로)
- **메일함**: 실제로 보내지 않는 초대·재설정 메일. 링크 열기, 링크 만료시키기
- 모든 요청 503, 이메일 발송 결과(접수·실패·확인 불가), 리버스 지오코딩 실패, 사진 변환 실패, 세션 강제 만료, 로그인 제한 초기화, 데이터 초기화

흔한 비밀번호로 거절되는 예: `123456789012345`, `password1234567`

장소·분류 mock 데이터는 회원 웹(plasurf-web)의 mock 카탈로그와 맞췄다. 카테고리 코드·아이콘(`cafe`/coffee 등 6개)과 성수동 가상 장소 14곳이 같고, 관리 화면의 경계 사례로 4곳(지번주소만·주소 없음·행정구역 미확인·최근 개업)을 더했다.

## 디자인 기준

색·글자·모서리·로고 기준은 [docs/design-system.md](docs/design-system.md)에 있다. 회원 웹과 같이 흑백 바탕에 파란 강조색(`#2A64E0`) 하나를 쓰고, 상태 색은 빨강·초록·호박색으로 제한한다.

## 브랜드 에셋

로고와 아이콘은 상위 작업 공간 `assets/`의 원본을 복사했다. 화면에는 회원 웹과 같은 mono 로고(원본에서 색만 바꿈, plasurf-web `public/brand`에서 복사)를 쓰고, 컬러 원본도 함께 둔다.

| 파일 | 원본 | 쓰는 곳 |
|---|---|---|
| `public/brand/logo-mono.svg` | plasurf-web `public/brand/logo-mono.svg` | 상단 헤더, 로그인·비밀번호 설정 화면 |
| `public/brand/symbol-mono.svg` | plasurf-web `public/brand/symbol-mono.svg` | 앱 시작 로딩 화면 |
| `public/brand/logo.svg`, `symbol.svg` | `assets/logos/primary/logo-primary.svg`, `assets/logos/symbol/logo-symbol.svg` | 컬러 원본 보관 |
| `public/fonts/PretendardVariable.woff2`, `OFL.txt` | plasurf-web `public/fonts` (Pretendard 1.3.9, SIL OFL 1.1) | 화면 글꼴 |
| `public/favicon.svg`, `favicon.ico` | `assets/icons/color/` | 브라우저 탭 |
| `public/apple-touch-icon.png`, `icon-192.png`, `icon-512.png` | `assets/icons/color/` | 홈 화면 추가 아이콘 |


## 구조

```
src/
  domain/            도메인 타입과 규칙: 권한, 공통 입력 기준(text), 비밀번호, 장소·분류 규칙
  clients/
    ports/           화면이 의존하는 클라이언트 인터페이스 (AdminClients: auth·places·taxonomy)
    mock/            메모리 백엔드: store(상태) + authApi·placesApi·taxonomyApi, seed, 지오코딩 흉내
    errors.ts        공통 오류 계약을 본뜬 ApiError
    index.ts         VITE_API_MODE에 따라 구현 선택
  features/auth/     세션 조회·만료 처리, 라우트 가드, 로그인·로그아웃, 재설정·초대 수락
  features/places/   장소 검색·등록·수정, 카카오 지도 위치 선택
  features/taxonomy/ 카테고리·레이블 관리
  features/admins/   관리자 목록(요약)·초대, 상세(초대 링크 재발급·역할 부여/해제·권한 요약)
  features/moderation/ 대상별 신고·신고 내용·신고 대상·조치 작성·적용 중인 제한
  components/        공용 UI (페이지 헤더, 조회 상태, 이탈 확인, 서버 필드 오류 매핑)
  app/               라우터, 레이아웃, 메뉴, 홈·상태 화면, QueryClient
  dev/               mock 전용 개발 패널
```

API가 확정되면 `clients/http/`에 같은 인터페이스의 구현을 추가하고 `clients/index.ts`에서 고르면 된다.

## E2E 테스트

`e2e/`에 주요 흐름을 Playwright로 둔다. 테스트마다 새 브라우저 컨텍스트(빈 localStorage → seed 상태)에서 시작하고, 카카오 지도 키는 비운다.
개발 서버(5174)와 동시에 돌릴 수 있도록 빌드 결과(`.e2e-dist`)를 `vite preview`로 띄운다.

| 파일 | 확인하는 흐름 |
|---|---|
| auth | 로그인 리다이렉트·실패 안내·원래 경로 복귀, 로그아웃 |
| home | 역할별 운영 요약 숫자와 이동, OWNER만 가진 관리자 화면 |
| places | 사진 업로드(처리 대기 → 새 사진, 출처, 저장 후 유지, GIF 거절), 대표 카테고리 필터 |
| taxonomy | 대표로 쓰는 카테고리 비활성화 409 → 해당 장소 목록 |
| admins | OWNER 계정 잠금, 초대 → 발송 상태 변화, 태그로 역할 해제·추가, 중복 이메일 초대 → 기존 계정 안내 |
| moderation | 대상별 신고 → 신고 내용 → 대상 → 조치 작성(신고 자동 연결) → 제한 → 해제, 고유 신고 계정 수, 작성 콘텐츠 신고, 대상 화면 제목(목록 미리보기·신고 당시 내용) |

## 진입 화면에서 정한 프로토타입 가정

| 항목 | 현재 동작 |
|---|---|
| 로그인 비밀번호 검사 | 길이(15~128자)를 검사하지 않는다. 설정할 때만 적용한다. 앞뒤 공백은 그대로 보낸다. |
| 로그인 실패 안내 | 없는 계정·초대 중 계정·비밀번호 불일치를 같은 문구로 보여준다. |
| 로그인 시도 제한 (mock) | 같은 이메일로 연속 5회 실패하면 30초 대기, 이후 실패마다 두 배(최대 15분). 실제 수치는 인증 구현에서 정한다. |
| 첫 화면 | 역할별 운영 요약: 신고 열람 권한이면 제한 없는 신고 대상 수·적용 중인 제한 수·최근 신고 대상 5개, 장소 관리 권한이면 휴업 장소 수(재영업 확인), 관리자 관리 권한이면 확인할 초대(링크 만료·폐기, 메일 실패·확인 불가). 숫자 세 개는 `GET /dashboard/summary`, 최근 신고 대상은 `GET /report-targets` 첫 페이지, 확인할 초대는 관리자 목록에서 만든다. 숫자를 누르면 해당 필터가 걸린 목록으로 간다. 아래에 바로가기. OWNER만 가졌거나 역할이 없으면 안내를 띄운다. |
| 권한 없는 메뉴 | 숨긴다. URL로 직접 들어오면 403. 역할 변경은 다음 세션 확인(창 포커스 등) 때 반영된다. |
| 세션 만료 | 관리자 세션은 마지막 유효한 요청부터 30분, 로그인부터 최대 8시간(mock도 같음, `expiresAt`은 먼저 오는 시각). 어떤 요청이든 `401 SESSION_UNAVAILABLE`이면 `/login?next=…&reason=expired`로 보내고 로그인 후 원래 경로로 돌아간다. 만료 직전 경고는 없다. |
| 로그아웃 | 세션 외 캐시를 지우고 안내 없이 `/login`으로 보낸다. |
| 환경 표시 | 헤더와 로그인 화면에 환경 배지, mock 모드면 MOCK 배지. |

## 인증 보조 화면에서 정한 프로토타입 가정

| 항목 | 현재 동작 |
|---|---|
| 새 비밀번호 입력 | 새 비밀번호 + 확인 입력. 글자 수는 NFC 코드 포인트로 세어 표시하고 15~128자를 화면에서도 검사한다. 앞뒤 공백이 있으면 "공백도 포함된다"고 알린다. |
| 흔한·유출 비밀번호 | 서버가 판정하고 화면은 필드 오류로 보여준다(`PASSWORD_INVALID`의 `password` 코드 `TOO_SHORT`·`TOO_LONG`·`BLOCKED`). |
| 재설정 요청 결과 | 계정 존재 여부와 관계없이 같은 접수 안내를 표시한다. 메일은 ACTIVE 계정에만 보내며, 재요청으로 새 링크를 발급하면 이전 링크는 폐기된다. 직전 60분 동안 접속 출처당 10회를 넘으면 `429`에 따른 대기 시간을 보여주고 요청을 막는다. 같은 이메일로 3회를 넘으면 같은 안내를 하고 발송만 생략한다. mock은 브라우저 하나를 접속 출처 하나로 취급한다. |
| 재설정 완료 | 자동 로그인하지 않고 `/login?reason=password-reset`으로 보낸다. 해당 관리자의 기존 세션은 모두 폐기된다. |
| 초대 수락 완료 | 자동 로그인하지 않고 `/login?reason=activated`로 보낸다. |
| 링크 사전 확인 | 화면을 열 때 `POST /auth/link-validations`로 링크를 먼저 확인한다. 쓸 수 없으면(`404 LINK_INVALID`) 입력 폼 없이 바로 안내하고, 유효하면 만료 시각과 (초대 링크만) 초대받은 이메일을 읽기 전용으로 보여준다. 확인이 일시적으로 실패하면 폼을 보여주고 제출할 때 다시 확인한다. |
| 쓸 수 없는 링크 | 만료·사용·폐기·발급자 권한 상실을 구분하지 않고 하나의 안내로 보여준다. 재설정은 "다시 받기", 초대는 "재발급 요청" 안내. 입력 중에 만료되면 제출할 때 같은 안내로 바뀐다. |
| 링크 유효 시간 | 초대는 메일 발송 접수가 확인돼 활성화된 때부터 24시간, 재설정은 발급부터 30분. 활성화 전 초대 링크는 `404 LINK_INVALID`. |
| 토큰 노출 | `<meta name="referrer" content="strict-origin">`: 외부 요청에는 출처만 보내 토큰이 든 경로·쿼리가 새지 않는다(카카오 지도 도메인 확인 때문에 `no-referrer` 대신 사용). 완료 후에는 `replace`로 이동해 토큰 주소가 뒤로 가기 기록에 남지 않는다. |

## 장소·분류 화면에서 정한 프로토타입 가정

| 항목 | 현재 동작 |
|---|---|
| 분류 삭제 | 없음. 사용 여부만 켜고 끈다. 코드는 등록 후 바꿀 수 없다. 코드 형식은 `^[a-z][a-z0-9_]{1,31}$`. |
| 분류 비활성화 | 대표로 쓰는 장소가 있으면 서버가 409로 거절하고, 화면은 개수와 해당 장소 목록 링크를 보여준다. 대표가 아닌 연결은 유지되고 새로 고를 때만 빠진다. 레이블은 비활성화해도 기존 연결이 남는다. |
| 카테고리 아이콘 | 회원 웹 `TypeIcon`이 아는 6개 코드(coffee·utensils·wine·book·palette·trees) 중에서 고른다. |
| 장소 검색 | 장소명·도로명주소 포함 검색 + 영업 상태 필터, 폐업 포함. 이름 → ID 순. 조건은 URL에 둔다. "더 보기"로 커서 페이지를 이어 받는다. |
| 목록 주소 | 도로명주소, 없으면 지번주소, 둘 다 없으면 확인된 지역명을 흐리게. 상태 확인 기록이 없으면 "기본값 (미확인)". |
| 수정 요청 | 바뀐 필드만 보낸다. 좌표(위도+경도), 카테고리+대표, 영업 상태+확인 정보, 개업일+출처는 묶어서 보낸다. 주소를 비우면 `null`로 지운다. |
| 영업 상태 변경 | 상태를 바꾸면(재영업 포함) 새 확인 출처·시각이 필요하다. 화면은 상태를 바꿀 때 출처를 비우고 확인 시각을 지금으로 채운다. 확인 시각은 미래 불가. 확인 정보 없이 영업 중으로 등록하면 상태를 보내지 않아 서버 기본값을 쓴다. |
| 개업일 | 출처와 함께. 미래 날짜 불가. |
| 장소 소개 | 기본 정보에 여러 줄 입력란(글자 수 표시, 최대 500자). 앞뒤 공백을 없애고 NFC 정규화해 보내며 줄바꿈은 유지한다. 비우고 저장하면 `null`로 지운다. 바뀌었을 때만 보낸다. 동시 수정 충돌에서는 "장소 소개" 묶음으로 비교한다. |
| 좌표 입력 | 숫자 입력 + "위도, 경도" 붙여넣기. 카카오 키가 있으면 지도를 눌러 고른다(소수점 6자리). |
| 행정구역 | 읽기 전용. 좌표가 바뀌면 "저장 시 다시 조회" 안내. 조회에 실패해도 저장하고, 저장 후 미확인이면 알림을 띄운다. |
| 이탈 확인 | 저장하지 않은 변경이 있으면 화면 이동 전에 확인 모달, 새로고침·탭 닫기에는 브라우저 확인. |
| 동시 수정 충돌 | 수정은 편집을 시작한 `version`을 `expectedVersion`으로 보낸다. `409 PLACE_VERSION_CONFLICT`가 오면 입력은 그대로 두고 최신 장소를 다시 읽어 비교 패널을 띄운다. 함께 저장되는 묶음(이름, 좌표, 주소 각각, 카테고리+대표, 레이블, 영업 상태+확인 정보, 개업일+출처, 사진) 단위로 다른 관리자만 바꾼 항목은 최신 값, 나만 바꾼 항목은 내 값, 둘 다 바꾼 항목은 하나씩 골라 반영한 뒤 최신 버전으로 다시 저장한다. "내 변경 버리고 최신 정보로"도 고를 수 있다. Mock 패널의 "다른 관리자가 이 장소를 수정"으로 재현한다. |
| 공용 장소 사진 | 장소당 최대 5장, **첫 번째가 대표**. 고르면 업로드 주소 발급 → 전송 → 처리 상태 조회(0.8초 간격, 최대 약 48초) 순으로 진행하고 ready면 "새 사진"으로 넣는다. 새 사진에만 출처(선택)를 입력한다. 순서는 화살표나 끌어다 놓기. 형식·크기는 화면에서 먼저 거르고, 올리거나 변환 중이면 저장을 막는다. |
| 사진 mock | 변환은 0.9초 뒤 끝나며 긴 변 800px JPEG data URL로 저장한다(localStorage 용량 때문). Chrome은 HEIC를 해독하지 못해 mock에서는 변환 실패로 나온다. 미첨부 업로드는 24시간 뒤 `deleting`으로 보이지만 실제 정리는 흉내 내지 않는다. |

## 관리자 관리 화면에서 정한 프로토타입 가정

| 항목 | 현재 동작 |
|---|---|
| 역할 변경 가능 여부 | `roleChangeDenial`(domain/adminAccounts.ts)로 화면과 mock이 같이 판정한다. OWNER는 자신 포함 모두의 SUPERADMIN을, SUPERADMIN은 OWNER 보유 계정과 자기 자신을 뺀 관리자의 SUPERADMIN을 바꾼다. OWNER 역할은 일반 기능에서 다루지 않는다. |
| 목록과 상세 | 목록(`/admins`)은 이메일·상태(재발급 필요 표시)·역할 태그(읽기 전용)·등록 시각만 보여준다. 행을 누르면 상세(`/admins/:id`)로 가서 계정 정보·초대 링크 재발급·역할 편집·권한 요약을 본다. 초대하면 만든 계정의 상세로 이동한다. |
| 역할 표시·편집 (상세) | 보유 역할을 태그로 보여준다. 해제할 수 있는 태그에는 ×, 바꿀 수 없는 태그(OWNER 등)에는 자물쇠와 이유 툴팁. "+ 역할" 메뉴에는 아직 없고 부여할 수 있는 역할만 나온다. 역할이 늘어도 같은 형태이고 권한은 보유 역할의 합집합이다. 역할 설명은 `ROLE_INFO`(domain/admin.ts). |
| 역할 해제 | 확인 모달을 거친다. 자기 역할이면 운영 화면을 못 쓰게 된다고 경고한다. 내 역할이 바뀌면 세션을 다시 확인해 메뉴를 갱신한다. |
| 초대 | 이메일 + 초기 역할(태그형 다중 선택, SUPERADMIN 기본). 역할은 하나 이상 필수다(빈 역할은 `400 ADMIN_INVALID`). 이메일은 소문자로 정규화한다. 이미 있는 이메일(`409 ADMIN_EMAIL_IN_USE`)이거나 응답을 받지 못하면(네트워크·5xx) 이메일로 계정을 찾아, 있으면 상태와 **계정 보기**를, 없으면 다시 보낼 수 있다고 안내한다. 성공하면 초대 등록을 알리고 상세에서 메일 발송 상태를 확인할 수 있게 한다. |
| 초대 메일 상태 | 초대 직후 상세로 이동해 `invitationDelivery`를 보여준다. 실패·확인 불가면 목록에도 표시하고 상세에서 재발급을 안내한다. mock은 Mock 패널의 발송 결과(접수·실패·확인 불가)에 따라 잠시 `pending` 뒤 확정되고, 접수면 그 시각에 링크를 활성화한다(다음 요청 때 반영). |
| 초대 상태 표시 | 목록은 "초대 중"과 "재발급 필요"만, 상세는 활성 링크의 발급·만료 시각, 만료됨, 쓸 수 있는 링크 없음, 접수 확인 중, 초대한 관리자를 보여준다. 접수 확인 중이면 "재발급 필요"를 띄우지 않는다. 최근 재발급이 실패·확인 불가여도 이전 활성 링크가 남아 있으면 그 링크를 만료 시각까지 쓸 수 있다고 안내한다. |
| 권한 요약 (상세) | 보유 역할의 권한을 합친 목록(`permissionsOf`). OWNER만 있으면 운영 업무에 SUPERADMIN이 필요하다고 안내한다. |
| 역할 이력 (상세) | 역할 부여·해제를 사건으로 펼쳐 최신순 타임라인으로 보여준다(누가·언제, 현재 보유 표시). 최초 OWNER처럼 부여자가 없으면 "초기 설정·시스템". 재부여는 새 이력으로 쌓인다. |
| 목록 | 관리자 수가 적다고 보고 모든 페이지를 이어 받는다. 등록 시각 → 이메일 순. |

## 신고·노출 제한 화면에서 정한 프로토타입 가정

| 화면 | 내용 |
|---|---|
| 대상별 신고 `/reports` | `GET /report-targets`로 대상(프로필·게시글·대표 리뷰)별 집계를 최근 신고 순으로 보여준다. 제목은 조회 시점의 `targetPreview`로 만든다(프로필 `@사용자명 · 닉네임`, 게시글 "장소의 게시글", 리뷰 "장소 리뷰 · ★별점", 삭제된 대상은 "삭제된 ○○ · 짧은 ID"). 대상 종류·제한 상태로 거른다. 행을 펼치면 그 대상의 신고가 나오고, 신고를 누르면 신고 내용으로 간다. 대상 이름을 누르면 대상 화면으로 간다. |
| 신고 내용 `/reports/:reportId` | 사유·접수 시각·신고 당시 버전·신고 프로필·설명, 신고 당시 증빙, 이 신고를 근거로 한 조치. **신고 대상 카드**를 누르면 대상 화면(연결된 신고)으로, **이 신고로 조치 작성**을 누르면 조치 작성 화면에 이 신고가 자동 연결된다. |
| 신고 대상 `/reports/targets/:type/:id` | 대상 하나를 조회하는 API가 없어 신고 수(`/reports/summary`)·연결된 신고(`/reports`)·증빙·조치 이력(`/moderation-actions`)을 조합한다. 제목은 목록에서 넘겨받은 미리보기, 없으면(주소로 바로 열면) 가장 최근 신고 당시 내용으로 만든다. 대상의 현재 상태·버전·작성자는 보여주지 않는다. 요약(신고 수·고유 신고 계정·최근 신고·노출 제한), 연결된 신고, (프로필이면) 이 프로필이 작성한 콘텐츠의 신고, 버전별 증빙, 조치 이력. 상태에 따라 "노출 제한 작성" 또는 "제한 해제 작성". |
| 조치 작성 `/reports/actions/new` | 적용 중인 제한이 있으면 해제, 없으면 제한을 작성한다. 판단 근거(필수, 1,000자)와 근거 신고를 고른다. 들어온 신고(`reportIds`)는 미리 선택되고, 이 대상에 연결할 수 없는 신고는 제외를 알린다. 신고 내용은 새 탭으로 열어 작성 중인 내용을 잃지 않게 한다. 다른 관리자가 먼저 처리해 409가 오면 최신 상태를 다시 읽어 알린다. |
| 적용 중인 제한 `/reports/restrictions` | `GET /moderation-actions?activeOnly=true`. 각 행의 `targetPreview`로 대상 이름을 보여준다. 대상 종류로 거르고, 누르면 대상 화면으로 간다. 회원 재검토 요청이 없으므로 운영자가 여기서 검토·해제한다. |

- 근거로 연결할 수 있는 신고: 같은 대상의 신고, 프로필 조치에는 그 프로필이 작성한 콘텐츠의 신고(`canLinkReport`, 화면·mock 공통).
- 대상별 활성 제한은 최대 하나. 해제는 같은 대상의 활성 제한 ID를 가리키고 원래 제한을 종료한다.
- 권한: 열람은 `reports:read`, 조치 작성은 `moderation:write`(모두 SUPERADMIN).
- 보관 기한(정책: 신고 접수 후 90일, 조치 근거면 그 조치 기한까지, 제한은 종료 후 90일, 증빙은 연결된 신고 중 가장 늦은 기한): 신고 내용에 파기 예정일과 규칙, 대상 화면의 신고 표·버전별 증빙·조치 이력에 보관 기한을 보여준다. 적용 중인 제한의 근거는 "제한 종료 시 결정". 14일 안에 파기될 신고가 있는 대상은 목록에 "D-n 파기"로 알린다(`domain/retention.ts`).
- mock 데이터: 가상 회원 8명(신고자 일부는 회원 웹 mock의 slow.surfer·jiyoon.zip·min.seoul·soom.days)과 광고 프로필·광고 게시글·광고 리뷰·사칭 프로필·비하 리뷰·정상 게시글. 광고 프로필은 제한 중, 비하 리뷰는 제한 후 해제 이력, 같은 계정의 두 프로필이 신고한 사례, 보관 기한이 임박한(80~86일 전 신고) 게시글이 있다. 증빙 사진은 SVG 자리표시.

## API 계약 반영 현황

### 확정 계약으로 반영함 (design/api/admin.md, openapi/admin.yaml)

- **공통 오류와 페이지**: 오류 본문의 `requestId`(`X-Request-Id`와 같은 값)를 오류 안내 아래에 "요청 ID"로 보여준다(mock도 붙인다). `limit`는 1~100(벗어나면 `400 VALIDATION_FAILED`), 쓸 수 없는 커서는 `400 INVALID_CURSOR`이고 화면은 커서를 버리고 첫 페이지부터 다시 읽는다.
- **비밀번호 오류**: `400 PASSWORD_INVALID`와 `password` 필드 코드 `TOO_SHORT`·`TOO_LONG`·`BLOCKED`.
- **분류 사용 수**: `AdminCategory.placeCount`·`primaryPlaceCount`, `AdminLabel.placeCount`. 폐업·휴업 장소도 센다.
- **대상별 신고 수**: `GET /reports/summary` → `{ reportCount, uniqueReporterAccountCount }`. 신고 대상 화면의 수는 이 API로 읽는다.
- **카테고리 아이콘**: `AdminCategory.iconCode`. 등록 시 필수, 수정은 바꿀 때만 보낸다. 선택지는 coffee·utensils·wine·book·palette·trees.
- **카테고리 비활성화**: 대표로 쓰는 장소가 있으면 `409 CATEGORY_STILL_PRIMARY`와 `details.affectedPlaceCount`. 화면은 개수와 "대표로 쓰는 장소 보기"(`/places?category=코드`, `primaryCategoryCode` 검색)로 안내한다. 일반 카테고리 연결은 유지된다.
- **장소 검색 `primaryCategoryCode`**: 장소 목록에 대표 카테고리 필터를 추가했다.
- **장소 사진**: 최대 5장, 첫 번째가 대표. `POST /place-photo-uploads`로 업로드 주소를 받아 원본을 보내고(mock은 전송을 흉내 냄), `GET /place-photo-uploads/{uploadId}`를 조회해 `ready`가 되면 목록에 넣는다. 저장은 `photos: [{ photoId } | { uploadId, source? }]`, 생략하면 유지·`[]`는 모두 제거. 출처는 새 사진에만 선택 입력. 준비 안 됨·소비·만료 업로드는 `409 PLACE_PHOTO_UPLOAD_UNAVAILABLE`로 사진 목록에 오류를 보여준다. 응답 사진은 `{ id, url, source }`.
- **초대 메일 발송 상태**: 초대는 `201 AdminAccountSummary`, 재발급은 `202 { invitationDelivery }`. `invitationDelivery.status`(`pending`·`accepted`·`failed`·`unknown`)와 갱신 시각을 보여주고, `pending` 동안 목록·상세를 1.5초마다 다시 읽는다. `accepted`는 발송 서비스가 접수했다는 뜻이다.
- **공통 오류 `details`**: `ApiError.details`로 오류별 부가 값을 받는다.
- **관리자 계정 상세**: `GET /admins/{adminId}` → `AdminAccountDetail`(`activatedAt`, `invitationIssuedBy { id, email }`).
- **재설정 요청 한도**: 직전 60분 동안 접속 출처 IP당 10회(초과 `429` + `Retry-After`), 정규화한 대상 이메일당 3회(초과 시 발송 생략, 같은 `202`). 링크는 발급부터 30분.
- **관리자 세션**: 마지막 유효한 요청부터 30분, 로그인부터 최대 8시간. 만료되면 `401 SESSION_UNAVAILABLE`.
- **관리 장소 목록**: `AdminPlaceSummary`에 `lotAddress`·`region`·대표 `photo`. 목록 주소는 도로명주소 → 지번주소 → 확인된 지역명 순으로 표시한다.
- **장소 편집 버전**: `AdminPlace.version`·`updatedAt`, `PATCH /places/{placeId}`의 필수 `expectedVersion`, 다르면 `409 PLACE_VERSION_CONFLICT`(아무것도 바꾸지 않음).
- **초대 링크 활성화**: 링크는 최신 발송 시도의 접수가 확인되면 활성화되고 그때부터 24시간 뒤 만료된다. 활성화할 때 기존 활성 링크를 폐기한다. 실패·확인 불가면 새 링크를 활성화하지 않고 이전 활성 링크는 원래 만료까지 쓸 수 있다. 새 시도를 시작하면 아직 활성화되지 않은 이전 시도는 폐기돼 늦게 접수돼도 활성화하지 않는다. `invitation`은 활성화된 최신 미사용·미폐기 링크만(만료돼도) 보여주고, 링크 사전 확인·수락은 활성화 여부를 확인한다. 수락하면 다른 미사용 초대 링크를 함께 폐기한다.
- **중복 이메일 초대**: `409 ADMIN_EMAIL_IN_USE`(필드 오류 없음, 추가 발송·역할 변경 없음). `GET /admins?email=`는 정규화한 이메일과 정확히 일치하는 계정만 준다.
- **대상별 신고 목록**: `GET /report-targets`(`targetType`·`restricted`·`cursor`·`limit`) → `{ targetType, targetId, reportCount, uniqueReporterAccountCount, latestReportedAt, activeRestrictionId, targetPreview, nextPurgeAt }`. 최근 신고 시각 → 대상 유형(`post`·`profile`·`review`) → 대상 ID 순. `targetPreview`는 프로필 `{ username, nickname }`, 게시글 `{ place }`, 리뷰 `{ place, rating }`, 삭제됐으면 `null`.
- **활성 제한 미리보기**: `GET /moderation-actions?activeOnly=true`의 각 행에 `targetPreview`.
- **관리자 홈 요약**: `GET /dashboard/summary` → `{ unrestrictedReportTargetCount, activeRestrictionCount, temporarilyClosedPlaceCount }`(SUPERADMIN).
- **역할 이력**: `GET /admins/{adminId}/role-assignments` → `{ id, roleCode, grantedAt, grantedBy, revokedAt, revokedBy }`, 부여 시각 → ID 내림차순.
- **보관 기한**: 신고·조치 `retainUntil`, 대상 `nextPurgeAt`. 신고는 접수 후 90일과 연결된 조치 기한 중 늦은 쪽(적용 중인 제한의 근거면 `null`), 조치는 제한 종료 후 90일(활성 제한은 `null`, 해제 기록은 원래 제한과 같음).
- **장소 소개**: `PlaceWrite.description`(선택, 문자열 또는 `null`), 응답은 `place.description`(없으면 `null`). 앞뒤 공백 제거·NFC 정규화 후 최대 500자, 넘으면 `400 PLACE_INVALID`의 `description` `TOO_LONG`. 등록에서 생략하면 비우고, 수정에서 생략하면 유지한다.
- **신고 목록**: `GET /reports`는 접수 시각 → ID 내림차순. 항목에 `ownerProfileIdAtReport`(신고 당시 소유 프로필)가 있고, `ownerProfileId`로 그 프로필 자체와 그 프로필이 작성한 게시글·대표 리뷰의 신고를 찾는다. 프로필 조치의 근거 신고를 고를 때 쓴다.
- **노출 조치 오류**: 입력 오류는 `400 MODERATION_INVALID`(`reason`의 `REQUIRED`·`TOO_LONG`, `reportIds`의 `NOT_LINKABLE`, `reversesActionId`의 `NOT_FOUND`), 상태 충돌은 `409 MODERATION_CONFLICT`(화면은 최신 상태를 다시 읽는다). 판단 근거는 1~1,000자. 조치 이력의 조회 조건 오류는 공통 `400 VALIDATION_FAILED`.
- **분류 코드**: 형식 `^[a-z][a-z0-9_]{1,31}$`(`code`의 `FORMAT`), 중복은 `409 CODE_DUPLICATE`(`code`의 `DUPLICATE`).
- **초대 입력 오류**: 이메일 형식은 `400 VALIDATION_FAILED`, 역할 오류만 `400 ADMIN_INVALID`.
- **링크 사전 확인**: `POST /auth/link-validations { purpose, token }` → `200 { expiresAt, email? }`, 쓸 수 없으면 `404 LINK_INVALID`. 링크를 소비하지 않고 발급자의 현재 초대 권한까지 확인한다.

### 아직 맞지 않는 것

관리자 웹이 쓰는 API는 모두 docs 계약에 있다. 대상 하나를 조회하는 API는 계약에 없어, 신고 대상·조치 작성 화면은 다른 API를 조합하고 대상의 현재 상태·버전·작성자는 보여주지 않는다. 오류 코드의 확정/임시 구분은 [errors.ts](src/clients/errors.ts)에 있다.

## 아직 없는 것

- 감사 이벤트: mock은 기록하지 않는다(감사 로그 조회 화면은 범위 밖).
- 같은 업소인지 불확실한 장소의 병합 확인.

## 회원 웹(plasurf-web)과 다른 점

회원 웹 프로토타입의 타입은 문서 API와 일부 다르다. 관리자 콘솔은 문서(design/api)를 따른다.

| 항목 | plasurf-web | 관리자 콘솔 (문서 API) |
|---|---|---|
| 휴업 상태 값 | `suspended` | `temporarilyClosed` |
| 주소 | `address` 하나 | `roadAddress`·`lotAddress` 분리, `locationDetail` |
| 장소 ID | `p1` 같은 문자열 | UUID |
