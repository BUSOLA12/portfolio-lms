#!/usr/bin/env bash
# setup.sh — turn a fresh Ubuntu 24.04 server into a running portfolio-lms host.
#
# Portable by design: plain Ubuntu, Node, PostgreSQL, Caddy and systemd, with
# nothing tied to one cloud. The same script provisions an Oracle Always Free
# VM today and any other Ubuntu server when we move.
#
# Safe to re-run. It never overwrites the environment files or the database
# password once they exist, so a second run only fills in what is missing.
#
# Usage, on the server:
#   sudo DOMAIN=greenatetech.com bash deploy/setup.sh
#
# Every setting below can be overridden from the environment the same way.

set -euo pipefail

DOMAIN="${DOMAIN:-greenatetech.com}"
API_DOMAIN="${API_DOMAIN:-api.${DOMAIN}}"
REPO_URL="${REPO_URL:-https://github.com/BUSOLA12/portfolio-lms.git}"
BRANCH="${BRANCH:-main}"
APP_USER="${APP_USER:-lms}"
APP_DIR="${APP_DIR:-/srv/portfolio-lms}"
ENV_DIR="${ENV_DIR:-/etc/portfolio-lms}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/portfolio-lms}"
DB_NAME="${DB_NAME:-portfolio_lms}"
DB_USER="${DB_USER:-lms}"
NODE_MAJOR="${NODE_MAJOR:-22}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEMPLATES="${SCRIPT_DIR}/templates"

export DOMAIN API_DOMAIN APP_USER APP_DIR ENV_DIR BACKUP_DIR DB_NAME DB_USER BRANCH
export DEBIAN_FRONTEND=noninteractive

step() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
note() { printf '    %s\n' "$*"; }
die() {
  printf '\033[1;31mERROR: %s\033[0m\n' "$*" >&2
  exit 1
}

# Fill a template, substituting only the variables we name, so `$` or `{uri}`
# anywhere else in the file is left exactly as written.
render() {
  local template="$1" target="$2"
  envsubst '${DOMAIN} ${API_DOMAIN} ${APP_USER} ${APP_DIR} ${ENV_DIR} ${BACKUP_DIR} ${DB_NAME} ${DB_USER} ${DB_PASSWORD} ${AUTH_SESSION_SECRET} ${ONE_TIME_TOKEN_SECRET}' \
    <"${TEMPLATES}/${template}" >"${target}"
}

[[ ${EUID} -eq 0 ]] || die "Run with sudo."
# shellcheck disable=SC1091
. /etc/os-release
[[ ${ID} == ubuntu ]] || die "Written for Ubuntu; this is ${PRETTY_NAME}."
[[ -d ${TEMPLATES} ]] || die "Templates not found at ${TEMPLATES}."

# ---------------------------------------------------------------------------
step "System packages and automatic security updates"
# Pre-answer iptables-persistent's install prompt, so nothing waits for a human.
echo 'iptables-persistent iptables-persistent/autosave_v4 boolean true' | debconf-set-selections
echo 'iptables-persistent iptables-persistent/autosave_v6 boolean true' | debconf-set-selections
apt-get update -y
apt-get upgrade -y
apt-get install -y ca-certificates curl gnupg git gettext-base openssl \
  postgresql iptables-persistent unattended-upgrades

# Security updates install themselves daily; a reboot, if one is needed, stays
# a decision for a person.
cat >/etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF

# ---------------------------------------------------------------------------
step "Firewall: open ports 80 and 443"
# Oracle's Ubuntu images ship iptables rules that end in a blanket REJECT, so
# opening the ports in the cloud console alone is not enough. Each rule goes in
# just above that REJECT. Elsewhere, where no REJECT exists, it is appended.
open_port() {
  local port="$1" line
  if iptables -C INPUT -p tcp -m state --state NEW --dport "${port}" -j ACCEPT 2>/dev/null; then
    note "port ${port} already open"
    return
  fi
  line="$(iptables -L INPUT --line-numbers -n | awk '$2 == "REJECT" { print $1; exit }')"
  if [[ -n ${line} ]]; then
    iptables -I INPUT "${line}" -p tcp -m state --state NEW --dport "${port}" -j ACCEPT
  else
    iptables -A INPUT -p tcp -m state --state NEW --dport "${port}" -j ACCEPT
  fi
  note "port ${port} opened"
}
open_port 80
open_port 443
netfilter-persistent save

# ---------------------------------------------------------------------------
step "Node.js ${NODE_MAJOR}"
if ! node --version 2>/dev/null | grep -q "^v${NODE_MAJOR}\."; then
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | bash -
  apt-get install -y nodejs
fi
note "node $(node --version), npm $(npm --version)"

# ---------------------------------------------------------------------------
step "Caddy (web server, automatic HTTPS)"
if ! command -v caddy >/dev/null; then
  apt-get install -y debian-keyring debian-archive-keyring apt-transport-https
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' |
    gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
    >/etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi
note "$(caddy version)"

# ---------------------------------------------------------------------------
step "Application user and directories"
if ! id -u "${APP_USER}" >/dev/null 2>&1; then
  useradd --system --create-home --home-dir "/var/lib/${APP_USER}" \
    --shell /usr/sbin/nologin "${APP_USER}"
fi
install -d -o "${APP_USER}" -g "${APP_USER}" -m 755 "${APP_DIR}"
install -d -o root -g "${APP_USER}" -m 750 "${ENV_DIR}"
install -d -o root -g root -m 700 "${BACKUP_DIR}"

# ---------------------------------------------------------------------------
step "PostgreSQL"
systemctl enable --now postgresql

if [[ -f ${ENV_DIR}/api.env ]]; then
  note "api.env exists; keeping the database password and secrets it holds"
else
  # First run only. Every secret is generated here and lives only in
  # ${ENV_DIR}, never in the repository.
  DB_PASSWORD="$(openssl rand -hex 24)"
  AUTH_SESSION_SECRET="$(openssl rand -hex 32)"
  ONE_TIME_TOKEN_SECRET="$(openssl rand -hex 32)"
  export DB_PASSWORD AUTH_SESSION_SECRET ONE_TIME_TOKEN_SECRET

  if ! runuser -u postgres -- psql -tAc "SELECT 1 FROM pg_roles WHERE rolname = '${DB_USER}'" | grep -q 1; then
    runuser -u postgres -- createuser "${DB_USER}"
  fi
  runuser -u postgres -- psql -v ON_ERROR_STOP=1 -q \
    -c "ALTER ROLE ${DB_USER} WITH LOGIN PASSWORD '${DB_PASSWORD}'"

  render api.env "${ENV_DIR}/api.env"
  note "wrote ${ENV_DIR}/api.env with fresh secrets"
fi

if ! runuser -u postgres -- psql -tAc "SELECT 1 FROM pg_database WHERE datname = '${DB_NAME}'" | grep -q 1; then
  runuser -u postgres -- createdb -O "${DB_USER}" "${DB_NAME}"
  note "created database ${DB_NAME}"
fi

[[ -f ${ENV_DIR}/web.env ]] || render web.env "${ENV_DIR}/web.env"
chown root:"${APP_USER}" "${ENV_DIR}"/*.env
chmod 640 "${ENV_DIR}"/*.env

# ---------------------------------------------------------------------------
step "Application code"
if [[ ! -d ${APP_DIR}/.git ]]; then
  runuser -u "${APP_USER}" -- git clone --branch "${BRANCH}" "${REPO_URL}" "${APP_DIR}"
else
  note "already cloned; deploy.sh brings it up to date"
fi

# ---------------------------------------------------------------------------
step "Services"
render lms-api.service /etc/systemd/system/lms-api.service
render lms-web.service /etc/systemd/system/lms-web.service
render lms-backup.service /etc/systemd/system/lms-backup.service
cp "${TEMPLATES}/lms-backup.timer" /etc/systemd/system/lms-backup.timer
install -m 755 "${SCRIPT_DIR}/backup.sh" /usr/local/bin/lms-backup
install -m 755 "${SCRIPT_DIR}/deploy.sh" /usr/local/bin/lms-deploy
systemctl daemon-reload
systemctl enable lms-api lms-web
systemctl enable --now lms-backup.timer

render Caddyfile /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null
systemctl enable caddy
systemctl reload-or-restart caddy

# ---------------------------------------------------------------------------
step "First deploy"
/usr/local/bin/lms-deploy

# ---------------------------------------------------------------------------
step "Done"
cat <<EOF

    The server is set up. Still to do by hand:

    1. Email. Fill in EMAIL_API_KEY (and check EMAIL_FROM) in:
         sudo nano ${ENV_DIR}/api.env
       then: sudo systemctl restart lms-api

    2. DNS. Point these A records at this server's public IP:
         ${DOMAIN}
         www.${DOMAIN}
         ${API_DOMAIN}
       Caddy fetches the HTTPS certificates on its own once they resolve.

    3. Later updates: sudo lms-deploy
EOF
