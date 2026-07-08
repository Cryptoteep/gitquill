#!/usr/bin/env bash
# End-to-end integration test for gitquill against a mock OpenAI server.
# Runs entirely in one process tree so the mock server stays alive.
set -u

ROOT="/home/z/gitquill"
GQ="$ROOT/dist/index.js"
MOCK_PID=""

cleanup() {
  if [ -n "$MOCK_PID" ] && kill -0 "$MOCK_PID" 2>/dev/null; then
    kill "$MOCK_PID" 2>/dev/null || true
    wait "$MOCK_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT

PASS=0
FAIL=0
fail() { echo "FAIL: $1"; FAIL=$((FAIL+1)); }
pass() { echo "PASS: $1"; PASS=$((PASS+1)); }
assert_contains() { # needle haystack label
  if printf '%s' "$2" | grep -qF "$1"; then pass "$3"; else fail "$3 (missing: $1)"; fi
}
assert_not_contains() { # needle haystack label
  if printf '%s' "$2" | grep -qF "$1"; then fail "$3 (unexpected: $1)"; else pass "$3"; fi
}
assert_match() { # regex haystack label
  if printf '%s' "$2" | grep -qE "$1"; then pass "$3"; else fail "$3 (no match: $1)"; fi
}

echo "=================================================="
echo "gitquill e2e — starting mock OpenAI server"
echo "=================================================="
cd "$ROOT"
bun test/mock-server.ts 11434 > /tmp/mock-openai.log 2>&1 &
MOCK_PID=$!
sleep 1.2
if ! curl -s -o /dev/null http://127.0.0.1:11434/v1/models; then
  echo "FATAL: mock server did not start"; cat /tmp/mock-openai.log; exit 2
fi
echo "mock server up (pid $MOCK_PID)"
echo ""

# Fresh test config dir so we don't touch the maintainer's real config
export GITQUILL_CONFIG_DIR=/tmp/gq-e2e-config
rm -rf "$GITQUILL_CONFIG_DIR"

# Fresh test repo
TESTREPO=/tmp/gq-e2e-repo
rm -rf "$TESTREPO"; mkdir -p "$TESTREPO"; cd "$TESTREPO"
git init -b main -q
git config user.email "tester@example.com"
git config user.name "Tester"

cat > app.js <<'JS'
function add(a, b) { return a + b; }
module.exports = { add };
JS
git add -A && git commit -q -m "feat(core): add add() helper"
cat >> app.js <<'JS'
function sub(a, b) { return a - b; }
module.exports.sub = sub;
JS
git add -A && git commit -q -m "feat(core): add sub() helper"
git tag v0.1.0
cat > README.md <<'MD'
# demo
MD
git add -A && git commit -q -m "docs: add readme"
cat >> app.js <<'JS'
function fix() { return true; }
JS
git add -A && git commit -q -m "fix(core): handle edge case"
git tag v0.2.0

# Configure gitquill to talk to the mock
$GQ config set provider.model mock-qwen2.5-coder:7b > /dev/null 2>&1
$GQ config set provider.baseUrl http://127.0.0.1:11434/v1 > /dev/null 2>&1
$GQ config set provider.apiKey mock > /dev/null 2>&1

echo "=================================================="
echo "TEST 1: doctor (should report provider reachable)"
echo "=================================================="
OUT=$($GQ doctor 2>&1)
echo "$OUT"
assert_contains "Provider reachable" "$OUT" "doctor: provider reachable"
assert_contains "All checks passed" "$OUT" "doctor: all checks passed"
echo ""

echo "=================================================="
echo "TEST 2: config show"
echo "=================================================="
OUT=$($GQ config show 2>&1)
echo "$OUT" | head -8
assert_contains "mock-qwen2.5-coder:7b" "$OUT" "config show: model present"
assert_contains "/tmp/gq-e2e-config/config.json" "$OUT" "config show: path printed"
echo ""

echo "=================================================="
echo "TEST 3: config provider preset (openai) then restore"
echo "=================================================="
OUT=$($GQ config provider openai 2>&1)
echo "$OUT"
assert_contains "openai" "$OUT" "preset openai applied"
$GQ config set provider.baseUrl http://127.0.0.1:11434/v1 > /dev/null 2>&1
$GQ config set provider.apiKey mock > /dev/null 2>&1
$GQ config set provider.model mock-qwen2.5-coder:7b > /dev/null 2>&1
echo ""

echo "=================================================="
echo "TEST 4: commit --dry-run (conventional, with body)"
echo "=================================================="
cat >> app.js <<'JS'

function mul(a, b) { return Number(a) * Number(b); }
module.exports.mul = mul;
JS
git add -A
OUT=$($GQ commit --dry-run 2>&1)
echo "$OUT"
assert_contains "proposed commit message" "$OUT" "commit dry-run: header shown"
assert_match "^feat\(" "$OUT" "commit dry-run: conventional header (feat)"
echo ""

echo "=================================================="
echo "TEST 5: BUGFIX — --no-conventional must NOT emit feat(): prefix"
echo "=================================================="
OUT=$($GQ commit --dry-run --no-conventional --no-body 2>&1)
echo "$OUT"
assert_contains "proposed commit message" "$OUT" "commit --no-conventional: runs"
assert_not_contains "feat(" "$OUT" "commit --no-conventional: no conventional prefix"
assert_match "Update [a-z]" "$OUT" "commit --no-conventional: imperative subject"
echo ""

echo "=================================================="
echo "TEST 6: commit --type/--scope hints influence the output"
echo "=================================================="
OUT=$($GQ commit --dry-run --type fix --scope auth 2>&1)
echo "$OUT"
assert_contains "fix(auth):" "$OUT" "commit: --type/--scope hints applied to output"
echo ""

echo "=================================================="
echo "TEST 7: commit --yes (REAL commit via mock)"
echo "=================================================="
OUT=$($GQ commit --yes 2>&1)
echo "$OUT"
assert_contains "Committed:" "$OUT" "commit --yes: committed"
LASTMSG=$(git log -1 --pretty=%s)
echo "actual last commit: $LASTMSG"
[ -n "$LASTMSG" ] && pass "commit --yes: git history updated" || fail "commit --yes: git history updated"
echo ""

echo "=================================================="
echo "TEST 8: BUGFIX — release --tag (was --version, collided w/ global)"
echo "=================================================="
OUT=$($GQ release --from v0.1.0 --to v0.2.0 --tag v0.2.0 2>&1)
echo "$OUT"
assert_contains "Features" "$OUT" "release --tag: Features section"
assert_contains "Bug Fixes" "$OUT" "release --tag: Bug Fixes section"
assert_contains "v0.2.0" "$OUT" "release --tag: version label present"
assert_not_contains "0.2.0" "$(printf '%s' "$OUT" | head -1)" "release --tag: did not abort to program version"
echo ""

echo "=================================================="
echo "TEST 9: release --out (write to file, with header)"
echo "=================================================="
OUT=$($GQ release --from v0.1.0 --to HEAD --out /tmp/gq-notes.md 2>&1)
echo "$OUT"
assert_contains "written to /tmp/gq-notes.md" "$OUT" "release: file written"
[ -s /tmp/gq-notes.md ] && pass "release: file non-empty" || fail "release: file non-empty"
echo "file head:"; head -3 /tmp/gq-notes.md
HEAD1=$(head -1 /tmp/gq-notes.md)
assert_match "^# " "$HEAD1" "release: file starts with header"
echo ""

echo "=================================================="
echo "TEST 10: release --no-header (suppress deterministic header)"
echo "=================================================="
OUT=$($GQ release --from v0.1.0 --to HEAD --tag v9.9.9 --no-header 2>&1)
echo "$OUT" | head -5
assert_not_contains "# gq-e2e-repo — v9.9.9" "$OUT" "release --no-header: no deterministic header"
echo ""

echo "=================================================="
echo "TEST 11: release --dry-run (list commits, no generation)"
echo "=================================================="
OUT=$($GQ release --from v0.1.0 --to HEAD --dry-run 2>&1)
echo "$OUT"
assert_contains "docs: add readme" "$OUT" "release dry-run: lists commits in range"
echo ""

echo "=================================================="
echo "TEST 12: commit when nothing staged (guardrail)"
echo "=================================================="
git add -A && git commit -q -m "chore: noop" 2>/dev/null || true
OUT=$($GQ commit --dry-run 2>&1)
echo "$OUT"
assert_contains "Nothing staged" "$OUT" "commit: nothing-staged guardrail"
echo ""

echo "=================================================="
echo "TEST 13: config set + persistence"
echo "=================================================="
OUT=$($GQ config set commit.language ru 2>&1)
echo "$OUT"
assert_contains "commit.language" "$OUT" "config set: language ru"
PERSISTED=$(cat "$GITQUILL_CONFIG_DIR/config.json" | grep -A4 '"commit"' | grep language)
assert_contains "ru" "$PERSISTED" "config set: persisted ru to disk"
echo ""

echo "=================================================="
echo "TEST 14: config init (repo-local override) + override applies"
echo "=================================================="
OUT=$($GQ config init 2>&1)
echo "$OUT"
assert_contains "Wrote repo-local override" "$OUT" "config init: wrote file"
[ -f .gitquill.json ] && pass "config init: file exists" || fail "config init: file exists"
# Make the override set commit.language=es and verify it wins over global (ru)
cat > .gitquill.json <<'JSON'
{
  "commit": { "language": "es" }
}
JSON
SHOW=$($GQ config show 2>&1)
# merged commit.language should be "es" (repo-local wins over global "ru")
MERGED=$(printf '%s' "$SHOW" | python3 -c "import sys,json; d=json.loads(''.join(l for l in sys.stdin if not l.startswith('#'))); print(d['commit']['language'])")
echo "merged commit.language = $MERGED (global=ru, repo=es)"
[ "$MERGED" = "es" ] && pass "override: repo-local language=es wins over global ru" || fail "override: repo-local language=es wins (got $MERGED)"
# init should refuse to overwrite without --force
OUT2=$($GQ config init 2>&1)
assert_contains "already exists" "$OUT2" "config init: refuses overwrite w/o --force"
rm -f .gitquill.json
echo ""

echo "=================================================="
echo "TEST 15: release with no tag (unreleased header)"
echo "=================================================="
OUT=$($GQ release --from v0.2.0 --to HEAD 2>&1)
echo "$OUT" | head -6
assert_match "# .+ \(unreleased\)" "$OUT" "release: unreleased header when no --tag"
echo ""

echo "=================================================="
echo "RESULT: $PASS passed, $FAIL failed"
echo "=================================================="
[ "$FAIL" -eq 0 ]