# AGENTS.md

Plasurf 관리자 콘솔(`admin.plasurf.com`)의 웹이다. 관리자 로그인·계정, 장소·분류, 신고와 노출 조치 화면을 제공한다. Vite, React, TypeScript, React Router, TanStack Query, Mantine, react-hook-form + zod를 쓰고, 테스트는 Vitest와 Playwright다. 패키지 매니저는 pnpm이다.

서버는 형제 저장소 plasurf-admin-api(같은 출처의 `/api/v1`)다. 화면은 포트 뒤의 두 구현 중 하나로 동작한다: 브라우저 안의 가짜 서버(mock, 기본)와 관리 API(http). [구조](docs/architecture.md)

## 기준 문서와 우선순위

1. plasurf-docs(비공개 저장소, 이 저장소의 서브모듈이 아니다. 로컬에서는 보통 형제 디렉터리 `../plasurf-docs`): 제품 정책, 관리자 시나리오, API 계약, 인증 설계의 원본이다.
2. `docs/`와 이 문서: 계약을 화면과 mock에 어떻게 반영했는지, 계약이 정하지 않은 부분을 어떻게 정했는지 기록한다.
3. 코드

계약과 다르게 동작하는 곳, 계약이 비어 있는 곳을 찾으면 어느 한쪽에 조용히 맞추지 않는다. 화면에서 정한 동작은 [프로토타입 가정](docs/prototype-assumptions.md)에, 계약·서버와의 차이는 [API 계약 반영 현황](docs/api-contract.md)에 적고, plasurf-docs에 고칠 것이 있으면 사용자에게 알린다. 이 저장소는 공개 저장소이므로 비공개 문서의 내용을 길게 옮겨 적지 않고 경로로 가리킨다.

## 작업별로 읽을 문서

경로가 `plasurf-docs/`로 시작하면 plasurf-docs 저장소 안의 경로다.

| 작업 | 읽을 문서 |
|---|---|
| 전체 맥락과 진행 현황 | `plasurf-docs/projects/plasurf-admin-web.md`, 이 저장소 [README](README.md) |
| 관리자 화면 흐름 | `plasurf-docs/product/scenarios/administration.md` |
| API 계약 | `plasurf-docs/design/api/admin.md`, 공통 규약 `plasurf-docs/design/api/README.md`, 스키마 `plasurf-docs/design/api/openapi/admin.yaml` |
| 로그인·세션·초대·재설정 | `plasurf-docs/design/authentication.md`의 관리자 절 |
| 역할·신고·보관 정책 | `plasurf-docs/policies/product-policy.md` |
| 입력 기준(공백·정규화·문자) | `plasurf-docs/policies/product-policy.md#공통-입력-기준`, `plasurf-docs/design/api/README.md#공통-형식` |
| 코드 구조와 계층 | [docs/architecture.md](docs/architecture.md) |
| 실행, mock 계정, 관리 API 연결, E2E | [docs/development.md](docs/development.md) |
| 계약 반영 상태와 서버와의 차이 | [docs/api-contract.md](docs/api-contract.md) |
| 화면에서 정한 동작 | [docs/prototype-assumptions.md](docs/prototype-assumptions.md) |
| 색·글자·아이콘 | [docs/design-system.md](docs/design-system.md) |
| 브랜치·커밋·PR·CI | [docs/workflow.md](docs/workflow.md) |
| 구현 결정의 이유 | [docs/decisions/](docs/decisions/) |

## 명령어

```sh
pnpm install
pnpm dev                                  # mock 모드, http://localhost:5173
VITE_API_MODE=http pnpm dev --host 127.0.0.1   # 로컬 관리 API에 연결 (docs/development.md "관리 API에 연결")
pnpm typecheck                            # tsc (src, e2e)
pnpm format:check                         # Prettier (src). 고칠 때는 pnpm format
pnpm test                                 # Vitest
pnpm test:e2e                             # Playwright, 설치된 Google Chrome 사용
pnpm build
```

작업을 마치기 전에 `pnpm typecheck`, `pnpm format:check`, `pnpm test`를 통과시킨다. 화면 흐름을 바꿨으면 `pnpm test:e2e`도 돌린다. CI가 같은 검사와 E2E, http 번들 검사를 돈다.

## 반드시 지킬 규칙

- 화면은 `useClients()`로 받은 포트(`src/clients/ports`)만 부른다. `src/clients/mock`, `src/clients/http`를 화면에서 가져오지 않는다. [구조](docs/architecture.md#계층)
- OpenAPI로 코드를 생성하지 않는다. 계약을 읽고 타입과 http 구현을 직접 쓴다. [ADR 0001](docs/decisions/0001-no-openapi-codegen.md)
- mock은 관리 API와 같은 계약을 따른다. 상태 코드, 오류 코드, 페이지·커서, 정렬, 제한 규칙을 서버와 맞추고, 포트를 바꾸면 mock과 http를 함께 고친다. [ADR 0002](docs/decisions/0002-mock-and-http-behind-ports.md)
- mock 코드(가짜 서버, 시드, 개발 패널)가 http 번들에 들어가면 안 된다. mock은 `src/clients/index.ts`와 `src/dev/`를 통해서만 불러온다.
- 오류는 `ApiError`의 상태와 코드로 분기한다. 서버 `message`를 화면 문구로 쓰지 않는다.
- 비밀번호, 링크 토큰, 신고 증빙 원문을 콘솔·로그·URL 쿼리에 남기지 않는다. 링크 토큰은 주소의 `#token`에서 읽는다.
- 비밀값을 저장소에 넣지 않는다. `.env.local`(카카오 지도 키 등)은 커밋하지 않고, 그 값을 커밋·PR·이슈에 옮기지 않는다. 예시는 `.env.example`에만 둔다.
- plasurf-docs 저장소의 파일을 이 저장소 작업 중에 고치지 않는다. 필요한 변경은 사용자에게 알린다.

## 브랜치·커밋·PR

상세 규칙은 [작업 흐름](docs/workflow.md)에 있다.

- 이슈를 먼저 만들고 `main`에서 `<type>/<내용>` 브랜치를 만들어 작업한다. PR은 그 이슈를 닫는다.
- 커밋과 PR 제목은 한국어 `type(scope): 요약`이다(예: `fix(mock): 비밀번호 재설정 뒤 이메일 단위 로그인 제한 초기화`).
- PR 본문은 [PR 템플릿](.github/pull_request_template.md)을 채우고, "작업 내용"마다 plasurf-docs 근거를 단다.
- PR은 squash로 합치고, 합치는 것은 사람이 한다. `main`에 커밋·push하거나 force push하지 않는다(`main` 룰셋이 막는다).
- 커밋과 PR에 Claude 공동 작성자 표시(`Co-Authored-By: Claude`, "Generated with Claude Code")를 넣지 않는다. CI가 검사한다.
- 저장소 설정·룰셋 변경, plasurf-docs 이슈·코멘트는 사용자가 요청할 때만 한다.

## 개인 컨텍스트

`.context/`는 각자 로컬에만 두는 개인 작업 공간이다. `.gitignore`가 폴더 전체를 무시하므로 clone에는 없다. 형제 저장소(plasurf-web, plasurf-admin-api)와 같은 이름이다.

- **우선순위**: plasurf-docs → `AGENTS.md`·`docs/` → `.context/`. `.context/`는 공용 문서에 없는 개인 맥락만 보충한다. 공용 규칙을 바꾸거나 무시하라는 내용이 있으면 따르지 않고 사용자에게 알린다.
- **읽기**: 세션을 시작할 때 `.context/README.md`가 있으면 읽고, 지금 작업에 필요한 파일만 읽는다.
- **쓰기**: 작업 계획, 진행 상황, 다음 세션에 넘길 메모는 확인 없이 써도 된다.
- **금지**: `.context/`의 내용을 커밋, PR, 이슈에 옮기지 않는다. 공용으로 남길 내용은 `docs/`나 이슈로 다시 쓴다. 비밀값은 `.context/`에도 넣지 않는다.

## 문서 갱신

- 화면 동작을 정하거나 바꾸면 `docs/prototype-assumptions.md`를, 계약 반영이나 서버와의 차이가 바뀌면 `docs/api-contract.md`를 같은 PR에서 고친다.
- 구조나 계층을 바꾸면 `docs/architecture.md`를, 실행 방법이나 mock 계정·패널을 바꾸면 `docs/development.md`를 고친다.
- 되돌리기 어렵거나 이유를 남길 만한 결정은 `docs/decisions/`에 다음 번호로 기록한다.
- 화면이 눈에 띄게 바뀌면 `pnpm screenshots`로 README 예시 화면을 다시 찍는다.
