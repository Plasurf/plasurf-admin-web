# 배포

관리자 웹의 운영 이미지, 이미지 빌드, 태그로 시작하는 운영 배포를 정리한다. 기준은 plasurf-docs의 운영 기준 "배포와 롤백"과 배포 기준 "관리자 접근"이다(plasurf-docs #97, #101).

## 구성

```
관리자 도메인 ── HTTPS 로드밸런서 ─┬─ /api/*  → Cloud Run plasurf-admin-api
                                  └─ 그 밖   → Cloud Run plasurf-admin-web (이 저장소의 이미지)
```

Cloud Run 서비스, 로드밸런서, 서비스 계정, Artifact Registry, GitHub OIDC 신뢰는 plasurf-infra Terraform이 만든다. 이 저장소는 이미지와 워크플로만 가진다. 이미지 버전(어떤 digest가 떠 있는지)은 이 저장소의 배포 워크플로가 정한다.

## 운영 이미지

[Dockerfile](../Dockerfile)이 http 모드(`VITE_API_MODE=http`, `VITE_APP_ENV=production`)로 빌드하고, 루트가 아닌 nginx가 8080 포트에서 정적 파일을 서빙한다. 설정은 [deploy/nginx.conf](../deploy/nginx.conf)다.

### 서빙 규칙

| 규칙 | 이유 |
|---|---|
| 화면 경로는 모두 `index.html`로 넘긴다. `/assets/`의 없는 파일만 404 | 클라이언트 라우팅 |
| `/invitation`, `/password-reset/confirm` 응답에 `Referrer-Policy: no-referrer` | 링크 토큰이 다른 출처로 새지 않게 한다. 화면도 문서 안의 meta를 같은 값으로 바꾼다(`useReferrerPolicy`) |
| 접근 로그에 쿼리 문자열을 남기지 않는다 | 예전 형식 링크(`?token=`)의 토큰 보호. 지금 링크는 `#token`이라 서버로 가지 않는다 |
| `/assets/`는 1년 캐시(`immutable`), 그 밖은 `no-cache` | 파일 이름에 내용 해시가 있다. `index.html`은 배포마다 새로 받는다 |
| `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, 서버 버전 숨김 | 기본 보안 헤더 |

로드밸런서와 Cloud Run의 요청 로그에는 URL 전체가 남는다. 이 로그의 쿼리 처리는 plasurf-infra 몫이다.

카카오 지도 JavaScript 키는 빌드 인자 `VITE_KAKAO_MAP_APP_KEY`로 넣는다. 번들에 그대로 들어가는 공개 키라 저장소 변수(`vars.KAKAO_MAP_APP_KEY`)로 둔다. 카카오 개발자 콘솔에 운영 도메인을 등록해야 지도가 뜬다. 키가 없으면 좌표를 직접 입력한다.

로컬에서 확인:

```sh
docker build -t plasurf-admin-web:local .
.github/scripts/smoke-test-image.sh plasurf-admin-web:local   # 서빙 규칙 검사
```

## 이미지 빌드

검사와 업로드를 나눈다. GCP 이미지 업로드 권한은 업로드만 하는 `image.yml`에만 준다.

- **CI의 이미지 빌드 잡**(`ci.yml`, PR과 `main`): 다른 검사가 모두 통과하면 이미지를 빌드하고 서빙 규칙 검사(`smoke-test-image.sh`)를 돈다. 필수 상태 검사다. 올리지 않는다.
- **이미지 워크플로**(`image.yml`): `main` push로 돈 CI가 성공하면(`workflow_run`) 그 커밋을 받아 다시 빌드·검사하고, Artifact Registry에 `admin-web:<전체 커밋 SHA>`로 올린다(`push-image.sh`). 저장소 변수 `GCP_IMAGE_PUSH`가 `true`일 때만 돈다. 같은 커밋의 이미지가 이미 있으면 다시 올리지 않는다.
- 올린 이미지의 digest는 그 커밋의 **커밋 상태** `이미지 digest`(설명에 digest)로 기록한다. 배포 워크플로가 승인 전에 GCP 권한 없이 이 값을 읽는다.

## 운영 배포

`.github/workflows/deploy.yml`이 `v*` 태그 push로 시작한다.

1. **배포 확인** 잡(`verify-release.sh`): 하나라도 확인하지 못하면 멈춘다.
   - 태그 형식이 `vX.Y.Z`
   - 태그 커밋이 `main`에 포함
   - 그 커밋의 필수 검사 4개(Co-Authored-By 검사, 검사와 빌드, E2E, 이미지 빌드)가 success
   - 그 커밋의 `이미지 digest` 상태가 있다
   - 통과하면 승인자가 볼 요약(태그, 커밋, digest, DB 변경 없음, 이전 릴리스, 변경 내용 링크)을 남긴다.
2. **운영 배포** 잡: GitHub `production` 환경의 필수 승인자 중 한 명이 승인해야 시작한다. 트래픽 100%를 받던 리비전(롤백 대상)을 기록하고, `admin-web@<digest>`로 서비스 이미지를 바꾼 뒤 트래픽을 최신 리비전으로 옮긴다(`gcloud run services update`, `update-traffic --to-latest`). 롤백으로 트래픽을 고정해 둔 상태여도 새 리비전이 100%를 받는다. 새로 빌드하지 않는다.

관리자 웹은 DB를 쓰지 않으므로 마이그레이션 단계가 없다.

### 릴리스하기

```sh
git switch main && git pull
git tag -a v1.2.3 -m "v1.2.3"     # main에 있는, 이미지가 올라간 커밋
git push origin v1.2.3
```

Actions의 **운영 배포** 실행에서 요약을 확인하고 승인한다. 한 번 올린 태그는 옮기거나 지우지 않는다(태그 룰셋이 막는다). 잘못 올렸으면 다음 번호로 새 태그를 만든다.

### 롤백

배포 잡 요약의 "배포 전 리비전"으로 트래픽을 되돌린다.

```sh
gcloud run services update-traffic plasurf-admin-web --region=asia-northeast3 --to-revisions=<리비전>=100
```

또는 이전 릴리스 커밋에 새 태그(다음 번호)를 달아 같은 절차로 배포한다.

## GitHub 설정

| 설정 | 값 |
|---|---|
| 태그 룰셋 `release-tags-create` | `refs/tags/v*` 생성은 저장소 관리자만 |
| 태그 룰셋 `release-tags-immutable` | `refs/tags/v*` 이동·삭제 금지(우회 없음) |
| 환경 `production` | 필수 승인자: 저장소 관리자 2명 중 한 명. 자기 승인 방지 끔. `v*` 태그에서만 배포 |
| 저장소 변수 | `GCP_IMAGE_PUSH`(`true`면 main에서 이미지 업로드), `KAKAO_MAP_APP_KEY` |
| 저장소 비밀값 | `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_IMAGE_PUSH_ACCOUNT`, `GCP_IMAGE_REPOSITORY` |
| `production` 환경 비밀값 | `GCP_DEPLOY_ACCOUNT` (승인된 배포 잡만 읽는다) |

비밀값의 값은 plasurf-infra Terraform 출력에서 받는다. 배포 잡은 프로젝트 ID와 번호가 공개 로그에 찍히지 않게 한다.

- 프로젝트 ID는 `GCP_IMAGE_REPOSITORY` 주소에서 꺼내 로그에서 가린다.
- 인증 액션은 자격 증명 파일과 환경 변수를 만들지 않고 15분짜리 액세스 토큰만 받는다. gcloud에는 이 토큰을 `--access-token-file`로 직접 넘긴다. 환경 변수를 내보내지 않으면 gcloud가 자격 증명을 찾지 못하기 때문이다.
- 서비스 주소에는 프로젝트 번호가 들어갈 수 있어 gcloud의 변경 명령 출력을 숨긴다. 실패하면 주소를 가리고 보여 준다.

## plasurf-infra에 필요한 것

이 저장소의 워크플로가 동작하려면 plasurf-infra에 다음이 있어야 한다.

- 이미지 업로드 계정의 허용 워크플로에 `Plasurf/plasurf-admin-web/.github/workflows/image.yml@refs/heads/main`
- 배포 계정: `plasurf-admin-web` 서비스 배포 권한, 런타임 서비스 계정 사용 권한, 이미지 저장소 읽기. GitHub OIDC에서 이 저장소의 `production` 환경 잡만 이 계정을 쓸 수 있다.
- Cloud Run `plasurf-admin-web`의 컨테이너 이미지를 Terraform이 되돌리지 않게 한다(이미지는 배포 워크플로가 관리).
- 위 값의 Terraform 출력
