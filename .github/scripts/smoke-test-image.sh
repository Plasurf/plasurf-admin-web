#!/usr/bin/env bash
# 관리자 웹 이미지를 띄워 서빙 규칙(docs/deploy.md "서빙 규칙")을 확인한다.
# 사용: .github/scripts/smoke-test-image.sh <이미지>
set -euo pipefail

image="${1:?이미지를 주세요}"
port=18080
name="admin-web-smoke-$$"

docker run -d --rm --name "$name" -p "127.0.0.1:$port:8080" "$image" >/dev/null
trap 'docker logs "$name" >"${RUNNER_TEMP:-/tmp}/admin-web-smoke.log" 2>&1 || true; docker stop "$name" >/dev/null 2>&1 || true' EXIT

base="http://127.0.0.1:$port"
for _ in $(seq 1 30); do curl -fsS -o /dev/null "$base/" 2>/dev/null && break; sleep 0.5; done

fail=0
check() { # 설명, 조건 결과
  if [ "$2" = ok ]; then echo "통과: $1"; else echo "실패: $1" >&2; fail=1; fi
}
status() { curl -s -o /dev/null -w '%{http_code}' "$base$1"; }
header() { curl -s -D - -o /dev/null "$base$1" | tr -d '\r' | grep -i "^$2:" | head -1 | cut -d' ' -f2- || true; }
is() { [ "$1" = "$2" ] && echo ok || echo "no ($1)"; }

check "/ 는 200" "$(is "$(status /)" 200)"
check "화면 경로(/reports/targets/post/x)는 index.html로 200" "$(is "$(status /reports/targets/post/x)" 200)"
check "없는 빌드 파일(/assets/none.js)은 404" "$(is "$(status /assets/none.js)" 404)"
check "/invitation 의 Referrer-Policy는 no-referrer" "$(is "$(header '/invitation?token=smoke-secret' Referrer-Policy)" no-referrer)"
check "/password-reset/confirm 의 Referrer-Policy는 no-referrer" "$(is "$(header /password-reset/confirm Referrer-Policy)" no-referrer)"
check "/login 에는 Referrer-Policy 헤더가 없다(문서의 meta가 기본 정책)" "$(is "$(header /login Referrer-Policy)" '')"
check "X-Content-Type-Options는 nosniff" "$(is "$(header /login X-Content-Type-Options)" nosniff)"
check "nginx 버전을 드러내지 않는다" "$(is "$(header / Server)" nginx)"

asset=$(curl -s "$base/" | grep -o '/assets/[^"]*\.js' | head -1)
check "빌드 파일은 오래 캐시" "$( [[ "$(header "$asset" Cache-Control)" == *immutable* ]] && echo ok || echo no)"
check "http 모드 번들(mock 표지 없음)" "$( curl -s "$base$asset" | grep -qF 'plasurf-admin-mock-' && echo no || echo ok)"

sleep 0.5
logs=$(docker logs "$name" 2>&1)
check "접근 로그에 토큰 쿼리가 없다" "$( grep -q 'smoke-secret' <<<"$logs" && echo no || echo ok)"
check "접근 로그에 경로는 남는다" "$( grep -q 'GET /invitation ' <<<"$logs" && echo ok || echo no)"

exit "$fail"
