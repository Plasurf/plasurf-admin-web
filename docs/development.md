# 개발 가이드

실행 방법, mock 백엔드, 테스트를 정리한다. 코드 구조는 [구조](architecture.md), 작업 규칙은 [작업 흐름](workflow.md)에 있다.

## 실행

```sh
pnpm install
pnpm dev        # http://localhost:5173
pnpm test       # 단위 테스트 (Vitest)
pnpm test:e2e   # E2E (Playwright, 설치된 Google Chrome 사용. 빌드 후 5180 포트에서 띄움)
pnpm typecheck
pnpm format     # Prettier
pnpm build
```

환경 변수는 [.env.example](../.env.example) 참고. `VITE_APP_ENV`는 헤더의 환경 배지를 정한다.

장소 좌표를 지도에서 고르려면 `.env.local`에 `VITE_KAKAO_MAP_APP_KEY`(카카오 JavaScript 키)를 넣고, 카카오 개발자 콘솔의 사이트 도메인에 `http://localhost:5173`를 등록한다. 키가 없으면 좌표를 직접 입력한다.

## 관리 API에 연결

`VITE_API_MODE=http`면 화면이 같은 출처의 `/api/v1`을 부르고, 개발 서버(`pnpm dev`)와 `vite preview`가 `/api`를 `VITE_API_PROXY_TARGET`(기본 `http://127.0.0.1:8081`)으로 넘긴다. 운영처럼 관리자 웹과 관리 API가 같은 출처라서 세션 쿠키(`Path=/api/v1`)와 Origin 검사가 그대로 동작한다.

1. plasurf-admin-api README의 "로컬 실행"대로 로컬 DB·Mailpit·관리 API를 띄운다(`docker compose --profile admin up --build`, `127.0.0.1:8081`).
2. 관리 API의 허용 출처(`ADMIN_ALLOWED_ORIGIN`, 로컬 Compose는 `http://127.0.0.1:5173`)와 **같은 주소**로 개발 서버를 연다. `localhost`로 열면 Origin이 달라 로그인·변경 요청이 `403`이다.

   ```sh
   VITE_API_MODE=http pnpm dev --host 127.0.0.1
   ```

3. 최초 관리자 계정은 관리 API에 만드는 절차가 없어 DB에 직접 넣는다(plasurf-admin-api README). 그 뒤 초대·재설정 메일은 Mailpit(`http://127.0.0.1:8025`)에서 받는다.

http 빌드에는 mock 코드(가짜 서버·시드·개발 패널)가 들어가지 않는다. 헤더의 `MOCK` 배지와 개발 패널도 없다.

## Mock 계정

공통 비밀번호 `plasurf admin 2026`

| 이메일               | 상태    | 역할                                                     |
| -------------------- | ------- | -------------------------------------------------------- |
| owner@plasurf.test   | ACTIVE  | OWNER, SUPERADMIN                                        |
| super@plasurf.test   | ACTIVE  | SUPERADMIN                                               |
| invited@plasurf.test | INVITED | SUPERADMIN (super@가 초대. 초대 수락 전에는 로그인 불가) |

화면 오른쪽 아래 **Mock** 버튼으로 다음을 할 수 있다. mock 상태는 브라우저 localStorage에 보존된다.

- 빠른 로그인, SUPERADMIN 역할 전환, 초대 링크 재발급(OWNER 이름으로)
- **메일함**: 실제로 보내지 않는 초대·재설정 메일. 링크 열기, 링크 만료시키기
- 모든 요청 503, 이메일 발송 결과(접수·실패·확인 불가), 리버스 지오코딩 실패, 사진 변환 실패, 세션 강제 만료, 로그인 제한 초기화, 데이터 초기화

흔한 비밀번호로 거절되는 예: `123456789012345`, `password1234567`

장소·분류 mock 데이터는 회원 웹(plasurf-web)의 mock 카탈로그와 맞췄다. 성수동 가상 장소 14곳이 같고(카테고리는 docs의 초기 11개와 기본 아이콘으로 바꿨다), 관리 화면의 경계 사례로 4곳(지번주소만·주소 없음·행정구역 미확인·최근 개업)을 더했다.

## 구조

계층과 디렉터리, 서버 구현을 고르는 방식은 [구조](architecture.md)에 있다.

## E2E 테스트

`e2e/`에 주요 흐름을 Playwright로 둔다. 테스트마다 새 브라우저 컨텍스트(빈 localStorage → seed 상태)에서 시작하고, 카카오 지도 키는 비운다.
개발 서버(5173)와 동시에 돌릴 수 있도록 빌드 결과(`.e2e-dist`)를 `vite preview`로 띄운다.

| 파일       | 확인하는 흐름                                                                                                                                               |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| auth       | 로그인 리다이렉트·실패 안내·원래 경로 복귀, 로그아웃                                                                                                        |
| home       | 역할별 운영 요약 숫자와 이동, OWNER만 가진 관리자 화면                                                                                                      |
| places     | 사진 업로드(처리 대기 → 새 사진, 출처, 저장 후 유지, GIF 거절), 대표 카테고리 필터                                                                          |
| taxonomy   | 대표로 쓰는 카테고리 비활성화 409 → 해당 장소 목록                                                                                                          |
| admins     | OWNER 계정 잠금, 초대 → 발송 상태 변화, 태그로 역할 해제·추가, 중복 이메일 초대 → 기존 계정 안내                                                            |
| moderation | 대상별 신고 → 신고 내용 → 대상 → 조치 작성(신고 자동 연결) → 제한 → 해제, 고유 신고 계정 수, 작성 콘텐츠 신고, 대상 화면 제목(목록 미리보기·신고 당시 내용) |

## 예시 화면 다시 찍기

README의 예시 화면은 `pnpm screenshots`로 다시 찍는다. E2E와 같은 방식으로 빌드 결과를 띄우고, seed 상태(카카오 지도 키 없음)에서 1440×900 화면을 2배 해상도로 찍어 `docs/images/`에 덮어쓴다. 찍는 화면과 순서는 [scripts/screenshots.spec.ts](../scripts/screenshots.spec.ts)에 있다. 화면이 바뀌면 다시 찍고 이미지를 직접 확인한 뒤 커밋한다.
