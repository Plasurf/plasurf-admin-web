#!/usr/bin/env bash
# image.yml에서 실행. 서빙 규칙 검사를 통과한 이미지(admin-web:candidate)를 전체 커밋 SHA 태그로 올리고 digest를 기록한다.
# 기록: 커밋 상태 "이미지 digest"(설명에 digest). 운영 배포 워크플로가 GCP 권한 없이 이 값을 읽어 승인 화면에 보여준다.
# 사용: .github/scripts/push-image.sh <이미지 주소(태그 제외)> <커밋 SHA>
# 환경 변수: TOKEN(Artifact Registry 접근 토큰), GH_TOKEN, GITHUB_REPOSITORY
set -euo pipefail

image="${1:?이미지 주소를 주세요}"
sha="${2:?커밋 SHA를 주세요}"
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || { echo "전체 커밋 SHA가 아니다: $sha" >&2; exit 1; }

echo "$TOKEN" | docker login -u oauth2accesstoken --password-stdin "https://${image%%/*}" >/dev/null

digest() { docker buildx imagetools inspect "$image:$sha" --format '{{.Manifest.Digest}}'; }

if found=$(digest 2>&1); then
  # 같은 커밋을 다시 실행한 경우. 이미 올린 이미지를 그대로 쓴다(태그를 덮어쓰지 않는다).
  result="이미 있음"
elif [[ $found == *"not found"* ]]; then
  docker tag admin-web:candidate "$image:$sha"
  docker push --quiet "$image:$sha" >/dev/null
  found=$(digest)
  result="올림"
else
  echo "이미지 저장소를 확인하지 못했습니다: $found" >&2
  exit 1
fi
[[ "$found" =~ ^sha256:[0-9a-f]{64}$ ]] || { echo "digest 형식이 아니다: $found" >&2; exit 1; }

gh api -X POST "repos/$GITHUB_REPOSITORY/statuses/$sha" \
  -f state=success -f context="이미지 digest" -f description="$found" >/dev/null

echo "admin-web $result: 커밋 $sha, $found" | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
