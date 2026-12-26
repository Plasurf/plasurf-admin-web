#!/usr/bin/env bash
# 운영 배포 전에 태그를 확인한다. 기준: docs/deploy.md "운영 배포"
# 1. 태그 형식 vX.Y.Z  2. 태그 커밋이 main에 포함  3. 그 커밋의 필수 검사 통과  4. 그 커밋의 이미지 digest 등록
# 하나라도 확인하지 못하면 실패한다. 통과하면 sha, digest를 GITHUB_OUTPUT에 쓰고 승인자가 볼 요약을 남긴다.
# 사용: .github/scripts/verify-release.sh <태그>   환경 변수: GH_TOKEN, GITHUB_REPOSITORY
set -euo pipefail

tag="${1:?태그를 주세요}"
repo="${GITHUB_REPOSITORY:?}"
out="${GITHUB_OUTPUT:-/dev/null}"
summary="${GITHUB_STEP_SUMMARY:-/dev/stdout}"
# CI 잡 이름. main 룰셋의 필수 상태 검사와 같다.
required=('Co-Authored-By 검사' '검사와 빌드' 'E2E' '이미지 빌드')

die() { echo "배포 중단: $*" >&2; echo "**배포 중단:** $*" >>"$summary"; exit 1; }

[[ "$tag" =~ ^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]] || die "태그 형식이 vX.Y.Z가 아니다: $tag"

sha=$(git rev-parse "refs/tags/$tag^{commit}") || die "태그 커밋을 찾지 못했다"
git fetch --quiet origin main
git merge-base --is-ancestor "$sha" origin/main || die "태그 커밋 $sha 이 main에 없다"

# 필수 검사: GitHub Actions가 남긴 이 커밋의 체크 중 이름별 최신 결과가 모두 success여야 한다.
checks=$(gh api "repos/$repo/commits/$sha/check-runs?per_page=100&filter=latest" \
  --jq '.check_runs[] | select(.app.slug == "github-actions") | "\(.name)\t\(.conclusion)"') || die "검사 결과를 읽지 못했다"
for name in "${required[@]}"; do
  conclusion=$(awk -F'\t' -v n="$name" '$1 == n { print $2; exit }' <<<"$checks")
  [ "$conclusion" = success ] || die "필수 검사 '$name' 결과가 success가 아니다: ${conclusion:-없음}"
done

# 이미지 digest: image.yml이 GitHub Actions 이름으로 남긴 커밋 상태에서 읽는다.
digest=$(gh api "repos/$repo/commits/$sha/statuses?per_page=100" \
  --jq '[.[] | select(.context == "이미지 digest" and .state == "success" and .creator.login == "github-actions[bot]")][0].description // ""') \
  || die "이미지 digest를 읽지 못했다"
[[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]] || die "이 커밋의 이미지 digest가 없다. main CI 성공 뒤 image.yml이 이미지를 올렸는지 확인한다"

joined=$(printf '%s, ' "${required[@]}"); joined=${joined%, }
previous=$(git tag --list 'v*' --sort=-v:refname --merged "$sha" | grep -vx "$tag" | head -1 || true)

{
  echo "sha=$sha"
  echo "digest=$digest"
} >>"$out"

cat >>"$summary" <<SUMMARY
## 운영 배포 확인

| 항목 | 값 |
|---|---|
| 태그 | \`$tag\` |
| 커밋 | \`$sha\` |
| 이미지 digest | \`$digest\` |
| 필수 검사 | $joined 모두 통과 |
| DB 변경 | 없음 (관리자 웹은 DB를 쓰지 않는다) |
| 이전 릴리스 | ${previous:-없음 (첫 배포)} |
| 롤백 | 배포 잡이 배포 전 리비전을 기록한다. 문제가 생기면 그 리비전으로 트래픽을 되돌린다 |

SUMMARY
if [ -n "$previous" ]; then
  echo "변경 내용: https://github.com/$repo/compare/$previous...$tag" >>"$summary"
fi
echo "확인 통과: $tag ($sha, $digest)"
