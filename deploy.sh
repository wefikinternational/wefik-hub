#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  WefikHR — Production Deploy
#
#  Usage:
#     bash deploy.sh
#     DEPLOY_BRANCH=hotfix bash deploy.sh
#     HEALTH_API=http://127.0.0.1:3000/api/health bash deploy.sh
#     DO_DB_BACKUP=0 bash deploy.sh       # skip pg_dump
#     ROLLBACK_ON_FAIL=0 bash deploy.sh   # leave a broken build up to debug
#
#  Requires: git, node >= 20, npm, pm2, pg_dump (postgresql-client).
#  One-time setup on a fresh box:
#     pm2 startup      # then run the command it prints, as root
#     pm2 save
# ─────────────────────────────────────────────────────────────────────────────
set -Eeuo pipefail

# ── Config ───────────────────────────────────────────────────────────────────
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BRANCH="${DEPLOY_BRANCH:-production}"
REMOTE="${DEPLOY_REMOTE:-origin}"

API_NAME="${API_NAME:-wefikhr-api}"
FE_NAME="${FE_NAME:-wefikhr-fe}"
API_PORT="${API_PORT:-3000}"
FE_PORT="${FE_PORT:-3001}"

# Confirmed against the Nest route map: HealthController is mapped at /health,
# not under the /api/v1 global prefix.
HEALTH_API="${HEALTH_API:-http://127.0.0.1:${API_PORT}/health}"
HEALTH_FE="${HEALTH_FE:-http://127.0.0.1:${FE_PORT}/}"
HEALTH_RETRIES="${HEALTH_RETRIES:-20}"
HEALTH_DELAY="${HEALTH_DELAY:-3}"
MAX_RESTARTS_OK="${MAX_RESTARTS_OK:-5}"

STATE_DIR="$APP_DIR/.deploy"
BACKUP_DIR="${BACKUP_DIR:-$STATE_DIR/backups}"
KEEP_BACKUPS="${KEEP_BACKUPS:-7}"
LOCK_FILE="${LOCK_FILE:-/tmp/wefikhr-deploy.lock}"

DO_DB_BACKUP="${DO_DB_BACKUP:-1}"
ROLLBACK_ON_FAIL="${ROLLBACK_ON_FAIL:-1}"

PREV_SHA=""
MIGRATIONS_RAN=0
API_ENTRY=""

# FIX: PM2's restart_time is cumulative over the process's whole life, not
# since this deploy. Comparing it directly to MAX_RESTARTS_OK aborts every
# future deploy once the counter is high. Record a baseline and compare deltas.
PRE_API_RESTARTS=0

# ── Output helpers ───────────────────────────────────────────────────────────
ts()   { date '+%Y-%m-%d %H:%M:%S'; }
log()  { printf '\033[0;36m[%s]\033[0m %s\n' "$(ts)" "$*"; }
ok()   { printf '\033[0;32m[%s] ✔ %s\033[0m\n' "$(ts)" "$*"; }
warn() { printf '\033[0;33m[%s] ! %s\033[0m\n' "$(ts)" "$*" >&2; }
die()  { printf '\033[0;31m[%s] ✘ %s\033[0m\n' "$(ts)" "$*" >&2; exit 1; }

on_error() {
  local line=$1
  warn "Deploy failed at line ${line}."
  if [[ "$ROLLBACK_ON_FAIL" == "1" && -n "$PREV_SHA" ]]; then
    rollback
  else
    warn "Rollback disabled or no previous SHA recorded. Leaving as-is."
  fi
  exit 1
}
trap 'on_error $LINENO' ERR

# ── Single-instance lock ─────────────────────────────────────────────────────
exec 200>"$LOCK_FILE"
flock -n 200 || die "Another deploy is already running (lock: $LOCK_FILE).
  If no deploy is actually running, a daemonised child is holding the fd.
  Clear it with: rm -f $LOCK_FILE"

# The PM2 daemon detaches and inherits every open fd, including 200 — which
# would hold this lock until the next `pm2 kill`. Close fd 200 for pm2 children.
pm2() { command pm2 "$@" 200>&-; }

mkdir -p "$STATE_DIR" "$BACKUP_DIR" "$STATE_DIR/logs"

# ── PM2 introspection helpers ────────────────────────────────────────────────
# FIX: `pm2 describe` exits 0 for stopped/errored processes too, so the old
# existence check took the reload path on a dead process. Check status.
pm2_online() {
  pm2 jlist 2>/dev/null | node -e '
    let r = "";
    process.stdin.on("data", d => r += d);
    process.stdin.on("end", () => {
      try {
        const a = JSON.parse(r).find(x => x.name === process.argv[1]);
        process.exit(a && a.pm2_env.status === "online" ? 0 : 1);
      } catch { process.exit(1); }
    });
  ' "$1"
}

pm2_exec_path() {
  pm2 jlist 2>/dev/null | node -e '
    let r = "";
    process.stdin.on("data", d => r += d);
    process.stdin.on("end", () => {
      try {
        const a = JSON.parse(r).find(x => x.name === process.argv[1]);
        console.log(a ? a.pm2_env.pm_exec_path : "");
      } catch { console.log(""); }
    });
  ' "$1"
}

restart_count() {
  pm2 jlist 2>/dev/null | node -e '
    let raw = "";
    process.stdin.on("data", d => raw += d);
    process.stdin.on("end", () => {
      try {
        const app = JSON.parse(raw).find(a => a.name === process.argv[1]);
        console.log(app ? app.pm2_env.restart_time : 0);
      } catch { console.log(0); }
    });
  ' "$1"
}

# ── Preflight ────────────────────────────────────────────────────────────────
preflight() {
  log "Preflight checks…"

  # `type -P` bypasses the pm2 shell function above and checks the real binary.
  for bin in git node npm pm2; do
    type -P "$bin" >/dev/null 2>&1 || die "'$bin' not found on PATH."
  done

  local node_major
  node_major="$(node -p 'process.versions.node.split(".")[0]')"
  (( node_major >= 20 )) || die "Node >= 20 required (found $(node -v))."

  [[ -f "$APP_DIR/backend/.env" ]] || die "Missing backend/.env"
  [[ -f "$APP_DIR/frontend/.env.production" || -f "$APP_DIR/frontend/.env" ]] \
    || die "Missing frontend/.env.production (or .env)"
  [[ -f "$APP_DIR/ecosystem.config.js" ]] || die "Missing ecosystem.config.js"

  grep -qE '^DATABASE_URL=' "$APP_DIR/backend/.env" || die "DATABASE_URL not set in backend/.env"

  # aaPanel drops an immutable .user.ini into any directory it treats as a PHP
  # site root. git reset/clean then fails with EPERM mid-deploy. Catch it here
  # rather than halfway through sync_source.
  local ini
  while IFS= read -r ini; do
    warn "Found aaPanel .user.ini at ${ini} — removing (site root must not be the repo)."
    chattr -i "$ini" 2>/dev/null || true
    rm -f "$ini"
  done < <(find "$APP_DIR" -name '.user.ini' 2>/dev/null)

  type -P pg_dump >/dev/null 2>&1 \
    || warn "pg_dump missing — deploys will run with no DB backup. Install postgresql-client."

  ok "Preflight passed."
}

# ── Source ───────────────────────────────────────────────────────────────────
sync_source() {
  cd "$APP_DIR"
  PREV_SHA="$(git rev-parse HEAD)"
  echo "$PREV_SHA" > "$STATE_DIR/last-good-sha"
  log "Current revision: ${PREV_SHA:0:8}"

  log "Fetching ${REMOTE}/${BRANCH}…"
  git fetch --prune "$REMOTE" "$BRANCH"

  git reset --hard "${REMOTE}/${BRANCH}"
  git clean -fd -e .env -e .env.production -e .deploy -e uploads -e storage

  local new_sha
  new_sha="$(git rev-parse HEAD)"
  ok "Checked out ${new_sha:0:8} ($(git log -1 --pretty=%s))"

  if [[ "$new_sha" == "$PREV_SHA" ]]; then
    warn "No new commits. Continuing anyway (rebuild + reload)."
  fi
}

# ── Database ─────────────────────────────────────────────────────────────────
read_database_url() {
  # FIX: the old `cut -d= -f2- | tr -d '"'\'''` stripped every quote anywhere
  # in the value, including inside a password, and broke on `export X=` lines
  # and trailing comments. Let dotenv parse it.
  ( cd "$APP_DIR/backend" && node -e '
      require("dotenv").config({ path: ".env" });
      process.stdout.write(process.env.DATABASE_URL || "");
    ' 2>/dev/null )
}

db_backup() {
  if [[ "$DO_DB_BACKUP" != "1" ]]; then
    warn "DB backup skipped (DO_DB_BACKUP=0)."
    return 0
  fi
  if ! type -P pg_dump >/dev/null 2>&1; then
    warn "pg_dump not found; skipping backup."
    return 0
  fi

  local db_url out
  db_url="$(read_database_url)"
  if [[ -z "$db_url" ]]; then
    warn "Could not read DATABASE_URL from backend/.env; skipping backup."
    return 0
  fi

  out="$BACKUP_DIR/wefikhr-$(date '+%Y%m%d-%H%M%S').dump"

  log "Backing up database → $(basename "$out")"
  pg_dump --format=custom --no-owner --no-acl --file="$out" "$db_url"
  ok "Backup written ($(du -h "$out" | cut -f1))."

  ls -1t "$BACKUP_DIR"/wefikhr-*.dump 2>/dev/null \
    | tail -n "+$((KEEP_BACKUPS + 1))" \
    | xargs -r rm -f
}

run_migrations() {
  cd "$APP_DIR/backend"

  log "Checking migration status…"
  npx prisma migrate status --config prisma.config.ts || true

  log "Applying migrations…"
  npx prisma migrate deploy --config prisma.config.ts
  MIGRATIONS_RAN=1
  ok "Migrations applied."
}

# ── Build ────────────────────────────────────────────────────────────────────
resolve_api_entry() {
  # tsc's output layout depends on rootDir and what `include` sweeps in, so
  # locate main.js rather than assuming dist/main.js.
  cd "$APP_DIR/backend"
  API_ENTRY="$(find dist -maxdepth 3 -name 'main.js' -print -quit 2>/dev/null || true)"
  [[ -n "$API_ENTRY" ]] || die "Backend build produced no main.js under dist/"
  export API_ENTRY
}

build_backend() {
  cd "$APP_DIR/backend"

  log "Installing backend dependencies (npm ci)…"
  # NODE_ENV is deliberately not 'production' here: the Nest and Prisma CLIs
  # are devDependencies and are needed to generate and build.
  npm ci --no-audit --no-fund

  log "Generating Prisma client…"
  # npm ci wipes node_modules, taking .prisma/client with it. Without this the
  # app dies at boot with "Cannot find module '.prisma/client/default'".
  npx prisma generate --config prisma.config.ts

  log "Building backend…"
  rm -rf dist
  npm run build

  resolve_api_entry
  ok "Backend built → ${API_ENTRY}"
}

build_frontend() {
  cd "$APP_DIR/frontend"

  log "Installing frontend dependencies (npm ci)…"
  # Explicit NODE_ENV: npm ci honours an inherited NODE_ENV=production and
  # would then drop typescript/tailwind/postcss, breaking the Next build.
  NODE_ENV=development npm ci --include=dev --no-audit --no-fund

  log "Building frontend…"
  # NOTE: this rewrites .next in place while the old `next start` is still
  # serving it. Clients mid-session can request chunk hashes that no longer
  # exist. That is why the frontend is restarted, not reloaded, below.
  NODE_ENV=production npm run build
  [[ -d .next ]] || die "Frontend build produced no .next directory"
  ok "Frontend built."
}

# ── Process management ───────────────────────────────────────────────────────
reload_services() {
  cd "$APP_DIR"

  # Baseline must be read before any delete (delete resets the counter to 0).
  PRE_API_RESTARTS="$(restart_count "$API_NAME")"

  # FIX: `pm2 reload <config>` applies env vars only. Changes to script, cwd,
  # exec_mode or instances are IGNORED on running processes. When tsc's output
  # layout shifts, reload keeps launching the old (now deleted) entry path and
  # the API crash-loops. Detect the mismatch and recreate instead.
  local running_script want_script
  running_script="$(pm2_exec_path "$API_NAME")"
  want_script="$APP_DIR/backend/$API_ENTRY"

  if [[ -n "$running_script" && "$running_script" != "$want_script" ]]; then
    warn "API entry changed:"
    warn "  running: ${running_script}"
    warn "  wanted:  ${want_script}"
    warn "Recreating the API process (reload cannot apply this)."
    pm2 delete "$API_NAME" || true
    PRE_API_RESTARTS=0
  fi

  if pm2_online "$API_NAME"; then
    log "Reloading API (zero-downtime)…"
    pm2 reload ecosystem.config.js --only "$API_NAME" --env production --update-env
  else
    log "Starting API…"
    pm2 start ecosystem.config.js --only "$API_NAME" --env production
    PRE_API_RESTARTS=0
  fi

  # FIX: the frontend gets restart, not reload. build_frontend already
  # rewrote .next underneath the running server, so a rolling reload would
  # leave workers serving a build that no longer exists on disk. A restart
  # costs a few seconds of downtime and is the honest trade here. Eliminating
  # it requires a release-directory layout (build to releases/<sha>, symlink,
  # then reload) — worth doing later if the gap matters.
  if pm2_online "$FE_NAME"; then
    log "Restarting frontend…"
    pm2 restart ecosystem.config.js --only "$FE_NAME" --env production --update-env
  else
    log "Starting frontend…"
    pm2 start ecosystem.config.js --only "$FE_NAME" --env production
  fi

  pm2 save
  ok "PM2 updated."
}

# ── Health ───────────────────────────────────────────────────────────────────
check_url() {
  local url=$1 label=$2 i code
  log "Health-checking ${label} (${url})…"
  for ((i = 1; i <= HEALTH_RETRIES; i++)); do
    code="$(curl -fsS -o /dev/null -w '%{http_code}' --max-time 5 "$url" 2>/dev/null || echo 000)"
    if [[ "$code" =~ ^(200|204|301|302|307)$ ]]; then
      ok "${label} healthy (HTTP ${code}) after ${i} attempt(s)."
      return 0
    fi
    sleep "$HEALTH_DELAY"
  done
  return 1
}

health_check() {
  # A crash-looping process will never answer curl. Catch it in seconds
  # instead of burning the full retry budget.
  sleep 5

  local restarts delta
  restarts="$(restart_count "$API_NAME")"
  delta=$(( restarts - PRE_API_RESTARTS ))
  (( delta < 0 )) && delta=0

  if (( delta > MAX_RESTARTS_OK )); then
    die "API is crash-looping (${delta} restarts since reload). See: pm2 logs $API_NAME --lines 50"
  fi

  check_url "$HEALTH_API" "API" || die "API failed health check. See: pm2 logs $API_NAME --lines 50"
  check_url "$HEALTH_FE"  "Frontend" || die "Frontend failed health check. See: pm2 logs $FE_NAME --lines 50"
}

# ── Rollback ─────────────────────────────────────────────────────────────────
rollback() {
  trap - ERR   # don't recurse if the rollback itself fails
  warn "Rolling back code to ${PREV_SHA:0:8}…"

  if [[ "$MIGRATIONS_RAN" == "1" ]]; then
    warn "NOTE: migrations already ran and are NOT reverted by this rollback."
    warn "If the failure is schema-related, restore from: $BACKUP_DIR"
  fi

  cd "$APP_DIR"
  git reset --hard "$PREV_SHA"

  (
    cd backend
    npm ci --no-audit --no-fund
    npx prisma generate --config prisma.config.ts
    rm -rf dist && npm run build
  ) || warn "Backend rebuild failed during rollback."

  resolve_api_entry || warn "No main.js found after rollback build."

  (
    cd frontend
    NODE_ENV=development npm ci --include=dev --no-audit --no-fund
    NODE_ENV=production npm run build
  ) || warn "Frontend rebuild failed during rollback."

  # Recreate rather than reload: the entry path may have moved back, and
  # reload would not pick that up.
  pm2 delete "$API_NAME" >/dev/null 2>&1 || true
  pm2 start ecosystem.config.js --only "$API_NAME" --env production || warn "API failed to start during rollback."
  pm2 restart ecosystem.config.js --only "$FE_NAME" --env production --update-env \
    || pm2 start ecosystem.config.js --only "$FE_NAME" --env production \
    || warn "Frontend failed to start during rollback."
  pm2 save

  if check_url "$HEALTH_API" "API (post-rollback)"; then
    ok "Rolled back to ${PREV_SHA:0:8} and healthy."
  else
    warn "Rollback completed but API still unhealthy. Manual intervention needed."
    warn "Logs: pm2 logs $API_NAME --lines 100"
  fi
}

# ── Main ─────────────────────────────────────────────────────────────────────
main() {
  local started
  started=$(date +%s)

  echo ""
  echo "════════════════════════════════════════════════"
  echo "  WefikHR — Production Deploy"
  echo "  Branch: ${REMOTE}/${BRANCH}   Host: $(hostname)"
  echo "════════════════════════════════════════════════"
  echo ""

  preflight
  sync_source
  db_backup
  build_backend
  build_frontend
  run_migrations
  reload_services
  health_check

  echo ""
  echo "════════════════════════════════════════════════"
  ok "Deploy complete in $(( $(date +%s) - started ))s — $(git rev-parse --short HEAD)"
  echo "  API:      http://127.0.0.1:${API_PORT}   (${API_ENTRY})"
  echo "  Frontend: http://127.0.0.1:${FE_PORT}"
  echo "  Logs:     pm2 logs | Status: pm2 status"
  echo "════════════════════════════════════════════════"
  echo ""
}

main "$@"