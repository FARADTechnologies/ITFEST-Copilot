#!/usr/bin/env bash
# Re-injects team state on startup / resume / clear / compact so nothing is lost after auto-compaction.
DIR="${CLAUDE_PROJECT_DIR:-.}"
echo "=== FARAD CONTEXT RESTORE ($(TZ=UTC-5 date '+%Y-%m-%d %H:%M') Astana) ==="
echo "INSTRUCTION: Before answering, re-read CLAUDE.md sections 2, 3 and 5, then continue from 'Next steps' below. Keep logging every prompt that sets direction, makes a decision or corrects AI output (CLAUDE.md section 5)."
echo
if [ -f "$DIR/memory/STATE.md" ]; then cat "$DIR/memory/STATE.md"; else echo "(memory/STATE.md missing — create it)"; fi
echo
echo "=== Last 5 AI-log entries (memory/AI_LOG_LOCAL.md) ==="
if [ -f "$DIR/memory/AI_LOG_LOCAL.md" ]; then grep -n '^## ' "$DIR/memory/AI_LOG_LOCAL.md" | tail -5; fi
echo
echo "=== git (last 5 commits) ==="
git -C "$DIR" log --oneline -5 2>/dev/null || true
exit 0
