#!/usr/bin/env bash
# backup.sh — dump the database to a dated file and keep the last 14 days.
#
# Installed by setup.sh as /usr/local/bin/lms-backup and run nightly by the
# lms-backup timer. A copy on the same server does not survive the server, so
# pull-backup.sh copies the latest dump to another machine.
#
# Restore with:
#   sudo -u postgres pg_restore --clean --if-exists -d portfolio_lms <file>.dump

set -euo pipefail

DB_NAME="${DB_NAME:-portfolio_lms}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/portfolio-lms}"
KEEP_DAYS="${KEEP_DAYS:-14}"

stamp="$(date -u +%Y%m%dT%H%MZ)"
target="${BACKUP_DIR}/${DB_NAME}-${stamp}.dump"

# Custom format: compressed, and restorable table by table if ever needed.
runuser -u postgres -- pg_dump --format=custom "${DB_NAME}" >"${target}.partial"
mv "${target}.partial" "${target}"
chmod 600 "${target}"
ln -sfn "${target}" "${BACKUP_DIR}/latest.dump"

find "${BACKUP_DIR}" -name "${DB_NAME}-*.dump" -mtime +"${KEEP_DAYS}" -delete

printf 'Backup written: %s (%s)\n' "${target}" "$(du -h "${target}" | cut -f1)"
