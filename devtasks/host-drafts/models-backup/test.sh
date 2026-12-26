#!/usr/bin/env bash
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
# Tries the installer's script in a scratch root: bash devtasks/host-drafts/models-backup/test.sh
set -Eeuo pipefail
export ATRIUM_BACKUP_ROOT="$(mktemp -d)"; R="$ATRIUM_BACKUP_ROOT"; trap 'rm -rf "$R"' EXIT
bash "$(dirname "$0")/install.sh"; run() { bash "$R/usr/local/sbin/atrium-models-backup"; }
run | grep -q 'atrium: no uploaded models'
M="$R/var/lib/atrium/models"; B="$R/var/backups/atrium-models"; mkdir -p "$M"
n() { printf '%064d.glb' "$1"; }
echo one > "$M/$(n 1)"; echo two > "$M/$(n 2)"; echo x > "$M/half.part"; echo x > "$M/odd name.glb"; ln -s /etc/passwd "$M/$(n 3)"
run | grep -q 'atrium: 2 new, 0 cleared, 2 kept'
[[ "$(stat -c %i "$M/$(n 1)")" == "$(stat -c %i "$B/$(n 1)")" ]]      # no second copy on the disk
rm "$M/$(n 1)"; run | grep -q 'atrium: 0 new, 0 cleared, 2 kept'; [[ "$(cat "$B/$(n 1)")" == one ]]
KEEP_DAYS=-1 run | grep -q '1 cleared, 1 kept'; [[ -e "$B/$(n 2)" ]]    # what the site still has is never cleared
echo "PASS"
