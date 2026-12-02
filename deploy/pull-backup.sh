#!/usr/bin/env bash
# pull-backup.sh — copy the server's latest database backup to this computer.
#
# Runs on your own machine (Git Bash on Windows), not on the server. This is
# the copy that survives if the server is reclaimed, banned or lost.
#
# Usage:
#   bash deploy/pull-backup.sh <server-ip>
#
# Optional: KEY=path/to/key DEST=path/to/folder bash deploy/pull-backup.sh <ip>

set -euo pipefail

HOST="${1:?Usage: bash deploy/pull-backup.sh <server-ip>}"
KEY="${KEY:-${HOME}/.ssh/oracle-greenatetech.key}"
DEST="${DEST:-${HOME}/portfolio-lms-backups}"
REMOTE_DIR="/var/backups/portfolio-lms"
KEEP="${KEEP:-30}"

ssh_server() { ssh -i "${KEY}" -o StrictHostKeyChecking=accept-new "ubuntu@${HOST}" "$@"; }

mkdir -p "${DEST}"

remote_file="$(ssh_server "sudo readlink -f ${REMOTE_DIR}/latest.dump")"
[[ -n ${remote_file} ]] || {
  echo "No backup found on the server yet." >&2
  exit 1
}
local_file="${DEST}/$(basename "${remote_file}")"

if [[ -f ${local_file} ]]; then
  echo "Already have ${local_file}"
else
  ssh_server "sudo cat '${remote_file}'" >"${local_file}.partial"
  mv "${local_file}.partial" "${local_file}"
  echo "Saved ${local_file}"
fi

# Keep the newest ${KEEP} locally.
ls -1t "${DEST}"/*.dump 2>/dev/null | tail -n +"$((KEEP + 1))" | xargs -r rm --
