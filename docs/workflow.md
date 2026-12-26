# 작업 흐름

브랜치, 커밋, PR, 머지 규칙이다. 사람과 에이전트 모두 따른다. 형제 저장소 plasurf-admin-api, plasurf-api와 같은 틀을 쓰고, 웹에 맞지 않는 부분(서브모듈, 자동 리뷰)은 뺐다.

## 브랜치

- `main`에서 브랜치를 만든다. 이름은 `<type>/<내용>` 형식이다(예: `feature/invite-retry`, `fix/mock-reset-throttle`).
- 브랜치 type은 `feature`, `fix`, `refactor`, `docs`, `chore`다.
- `main`에는 직접 커밋하지 않는다. 모든 변경은 PR로 합친다. `main` 룰셋이 직접 push, force push, 삭제를 막는다.

## 커밋 메시지

한국어 `type(scope): 요약` 형식을 쓴다.

```text
fix(mock): 비밀번호 재설정 뒤 이메일 단위 로그인 제한 초기화

- 근거: plasurf-docs design/authentication.md#관리자-비밀번호-재설정
```

| type | 쓰는 경우 |
|---|---|
| `feat` | 화면·동작 추가 또는 변경 |
| `fix` | 잘못된 동작이나 계약·정책과 다른 동작 수정 |
| `refactor` | 동작을 바꾸지 않는 구조 변경 |
| `test` | 테스트만 추가·수정 |
| `docs` | `docs/`, `README.md` |
| `chore` | 빌드, CI, 설정, 의존성 |

- scope는 화면 영역(`auth`, `admins`, `moderation`, `places`, `taxonomy`, `home`)이나 `mock`, `http`, `ui`, `ci`다. 여러 영역에 걸치면 생략한다.
- 요약은 결과를 쓴다("~ 추가", "~ 수정", "~로 바꾸기"). 본문은 필요할 때만 `-` 목록으로 쓰고, 근거가 된 plasurf-docs 절을 적는다.
- `Co-Authored-By` 줄에 Claude 이름이나 Anthropic 주소(`noreply@anthropic.com`)를 넣지 않는다. AI 도구가 자동으로 붙이는 줄도 지우고 커밋한다. PR 본문에도 "Generated with Claude Code" 같은 표시를 넣지 않는다. CI "Co-Authored-By 검사"가 PR과 push로 새로 들어오는 커밋을 검사한다. 이 규칙을 들이기 전(#39)의 기록은 검사하지 않는다.

## 커밋 단위

PR은 squash로 합치므로 `main`에는 PR 하나가 커밋 하나로 남는다. 브랜치 안의 커밋은 리뷰를 돕기 위한 단위다.

- 커밋 하나에 목적 하나를 담는다. 리팩터링과 동작 변경을 섞지 않는다.
- 테스트는 검증하는 코드와 같은 커밋에 넣는다.
- 리뷰 지적 수정은 새 커밋으로 추가한다. push한 브랜치의 이력은 다시 쓰지 않는다.

## PR

### 단위

PR 하나에 이슈 하나를 담는다. 먼저 이슈에 배경과 할 일을 적고, PR은 그 이슈를 닫는다. 업무와 무관한 리팩터링, 의존성·빌드 변경은 따로 PR을 만든다.

### 제목

squash 커밋 제목이 PR 제목이 된다(저장소 설정). 제목을 커밋 메시지 형식으로 쓴다(예: `fix(mock): 비밀번호 재설정 뒤 이메일 단위 로그인 제한 초기화`).

### 올리기 전 확인

1. `pnpm typecheck`, `pnpm format:check`, `pnpm test`가 통과한다. 화면 흐름을 바꿨으면 `pnpm test:e2e`도 돌린다.
2. 동작이나 구조를 바꿨으면 `docs/`(개발 가이드, 프로토타입 가정, API 계약 반영 현황)를 같은 PR에서 고쳤다.
3. plasurf-docs와 맞지 않는 부분을 찾았으면 [API 계약 반영 현황](api-contract.md)에 적고, 문서 수정이 필요하면 PR 본문에 남긴다. plasurf-docs는 이 저장소 작업에서 고치지 않는다.

본문은 [PR 템플릿](../.github/pull_request_template.md)을 따른다. "관련 이슈"에는 이 PR로 이슈가 끝날 때만 `closes #번호`를 쓰고, 관련만 있으면 `#번호`만 적는다.

## CI

`.github/workflows/ci.yml`이 PR과 `main` push마다 돈다. 셋 다 통과해야 머지할 수 있다(`main` 룰셋의 필수 상태 검사).

| 잡 | 하는 일 |
|---|---|
| Co-Authored-By 검사 | 새로 들어온 커밋의 공동 작성자 줄 검사 |
| 검사와 빌드 | 타입 검사, 포맷 검사, 단위 테스트, mock 빌드, http 빌드, http 번들에 mock 코드가 없는지 확인 |
| E2E | mock 모드 빌드를 띄워 Playwright 실행. 실패하면 trace·스크린샷을 아티팩트로 올린다 |

잡 이름을 바꾸면 `main` 룰셋의 필수 상태 검사도 같이 고친다.

## 합치기

- squash로만 합친다(저장소 설정과 룰셋). 합치기 직전 PR 제목이 커밋 메시지 형식인지 확인한다.
- 합치는 것은 사람이 한다.
- 합친 브랜치는 GitHub가 자동으로 지운다. 로컬 브랜치는 직접 지운다.

## 에이전트 권한

| 동작 | 권한 |
|---|---|
| 작업 브랜치 생성, 브랜치 안의 커밋 | 스스로 한다. 커밋 전에 [올리기 전 확인](#올리기-전-확인) 1번을 통과시킨다 |
| 이슈 생성, push, PR 생성 | 사용자가 요청한 작업 흐름 안에서 한다 |
| PR 제목·본문 수정, 리뷰 지적 반영 커밋 | 해당 PR 작업을 요청받은 경우에 한다 |
| `main`에 커밋·push, PR 합치기, 이력 다시 쓰기(force push) | 하지 않는다 |
| 저장소 설정·룰셋 변경 | 사용자가 요청했을 때만 한다 |
| `plasurf-docs` 저장소 작업(파일 수정, 커밋) | 하지 않는다. 필요한 변경은 사용자에게 알린다. 이슈·코멘트는 요청받았을 때만 한다 |
| 커밋·PR에 Claude 공동 작성자 표시 | 하지 않는다 |
