#!/usr/bin/env bash
# http 모드 빌드 결과에 mock 코드(가짜 서버·시드·개발 패널)가 들어가지 않았는지 확인한다.
# 근거: docs/development.md "관리 API에 연결" — src/clients/index.ts가 VITE_API_MODE를 직접 비교해 mock을 번들에서 뺀다.
# 사용: .github/scripts/check-http-bundle.sh <빌드 출력 디렉터리>
set -euo pipefail

dir="${1:?빌드 출력 디렉터리를 주세요}"
# mock 저장소 키, mock 계정 도메인, mock 공통 비밀번호. 하나라도 있으면 mock 코드가 섞인 것이다.
markers=('plasurf-admin-mock-' '@plasurf.test' 'plasurf admin 2026')

status=0
for m in "${markers[@]}"; do
  if grep -rlF -- "$m" "$dir"; then
    echo "http 빌드에 mock 표지 '$m'가 있다." >&2
    status=1
  fi
done
[ "$status" -eq 0 ] && echo "http 빌드에 mock 코드 없음 ($dir)"
exit "$status"
