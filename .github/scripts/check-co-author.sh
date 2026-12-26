#!/usr/bin/env bash
# 커밋 메시지의 Co-Authored-By 줄에 Claude 이름이나 Anthropic 주소가 있으면 실패한다.
# 근거: docs/workflow.md "커밋 메시지" (plasurf-admin-api·plasurf-api와 같은 규칙)
# 사용: .github/scripts/check-co-author.sh <검사할 범위>  예: origin/main..HEAD
# 이 규칙을 들이기 전(#39) 기록에는 이 줄이 남아 있으므로 전체 기록이 아니라 새로 들어오는 범위만 검사한다.
set -euo pipefail

range="${1:?검사할 범위를 주세요 (예: origin/main..HEAD)}"
found=$(git log -E -i --grep='^co-authored-by:.*(claude|anthropic)' --format='%h %s' "$range")

if [ -n "$found" ]; then
  echo "Co-Authored-By에 Claude 이름이나 Anthropic 주소가 있는 커밋:"
  echo "$found"
  echo "해당 줄을 지우고 커밋을 다시 만들어 주세요. (git commit --amend 또는 git rebase)"
  exit 1
fi
echo "Co-Authored-By 검사 통과 ($range)"
