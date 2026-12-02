#!/usr/bin/env bash
# deploy.sh — bring the server up to date with the branch on GitHub.
#
# Installed by setup.sh as /usr/local/bin/lms-deploy. Run it after pushing:
#   sudo lms-deploy
#
# Order matters: install, build, migrate, then restart. A failed migration
# stops the deploy before the new code starts, so new code never runs against
# an unmigrated database — the same guarantee Railway's pre-deploy gave.

set -euo pipefail

APP_USER="${APP_USER:-lms}"
APP_DIR="${APP_DIR:-/srv/portfolio-lms}"
ENV_DIR="${ENV_DIR:-/etc/portfolio-lms}"
BRANCH="${BRANCH:-main}"

step() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
die() {
  printf '\033[1;31mERROR: %s\033[0m\n' "$*" >&2
  exit 1
}

# Run a command as the app user, with one env file loaded into its shell.
as_app() {
  local env_file="$1"
  shift
  runuser -u "${APP_USER}" -- bash -c \
    "set -euo pipefail; set -a; . '${env_file}'; set +a; cd '${APP_DIR}'; $*"
}

[[ ${EUID} -eq 0 ]] || die "Run with sudo."
cd "${APP_DIR}"

step "Fetch ${BRANCH}"
# The server holds no edits of its own; it always matches the remote exactly.
runuser -u "${APP_USER}" -- git -C "${APP_DIR}" fetch --prune origin
runuser -u "${APP_USER}" -- git -C "${APP_DIR}" reset --hard "origin/${BRANCH}"
runuser -u "${APP_USER}" -- git -C "${APP_DIR}" log -1 --format='    %h %s'

step "Install dependencies"
# api.env sets NODE_ENV=production, which would make npm skip devDependencies.
# Install everything, so a build never fails for want of a build-time package.
as_app "${ENV_DIR}/api.env" "npm ci --include=dev --no-audit --no-fund"

step "Build the API (prisma generate)"
as_app "${ENV_DIR}/api.env" "npm run build --workspace @platform/api"

step "Migrate the database"
as_app "${ENV_DIR}/api.env" "npx prisma migrate deploy --schema apps/api/prisma/schema.prisma"

step "Build the web app"
# NEXT_PUBLIC_* values are baked into the browser bundle at build time, which
# is why web.env is loaded here and not only when the service starts.
as_app "${ENV_DIR}/web.env" "npm run build --workspace @platform/web"

step "Restart services"
systemctl restart lms-api lms-web

step "Health check"
for attempt in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:4000/health >/dev/null 2>&1 &&
    curl -fsS -o /dev/null http://127.0.0.1:3000/login 2>/dev/null; then
    printf '    API and web app are answering.\n'
    exit 0
  fi
  sleep 2
done
die "Services did not come up. Check: sudo journalctl -u lms-api -u lms-web -n 100"
