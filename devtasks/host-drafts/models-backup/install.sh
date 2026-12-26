#!/usr/bin/env bash
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
#
# Installs an hourly copy of the uploaded models (PREBRIEF-model-upload.md §12). Run as root on the host.
# Safe to run again. To remove: systemctl disable --now atrium-models-backup.timer
#
# The copies are HARD LINKS: a stored model is never changed in place (it is named by its hash and renamed in
# whole), so a second name for it costs no space and keeps it when the first is deleted. They protect against a
# deletion, a mistake or a bug. They are on the same disk, so they do NOT protect against losing the disk.
set -Eeuo pipefail
ROOT="${ATRIUM_BACKUP_ROOT:-}"      # a scratch root, for the test
[[ -n "$ROOT" || "$(id -u)" -eq 0 ]] || { echo "run as root" >&2; exit 1; }
umask 077
mkdir -p "$ROOT/usr/local/sbin" "$ROOT/etc/systemd/system"

cat > "$ROOT/usr/local/sbin/atrium-models-backup" <<'SCRIPT'
#!/usr/bin/env bash
# Hourly, as root: see the installer, devtasks/host-drafts/models-backup/install.sh in the Atrium repository.
set -Eeuo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
ROOT="${ATRIUM_BACKUP_ROOT:-}"
KEEP_DAYS="${KEEP_DAYS:-30}"        # a deleted model stays in the copies this long
umask 077
for site in atrium atrium-dev; do
  from="$ROOT/var/lib/$site/models"
  to="$ROOT/var/backups/$site-models"
  [[ -d "$from" && ! -L "$from" ]] || { echo "$site: no uploaded models"; continue; }
  mkdir -p "$to"
  new=0
  while IFS= read -r -d '' file; do
    name="${file##*/}"
    [[ "$name" =~ ^[0-9a-f]{64}\.glb$ ]] || continue
    # -P: a link in the folder is never followed. Gone since the list was made: next time.
    if [[ ! -e "$to/$name" ]] && ln -P -- "$file" "$to/$name" 2>/dev/null; then new=$((new + 1)); fi
  done < <(find -P "$from" -maxdepth 1 -type f -name '*.glb' -print0)
  # One name left: the site deleted it. Its change time is when that happened.
  gone=$(find -P "$to" -maxdepth 1 -type f -name '*.glb' -links 1 -cmin "+$((KEEP_DAYS * 1440))" -print -delete | wc -l)
  echo "$site: $new new, $gone cleared, $(find -P "$to" -maxdepth 1 -type f | wc -l) kept"
done
SCRIPT
chmod 0755 "$ROOT/usr/local/sbin/atrium-models-backup"

cat > "$ROOT/etc/systemd/system/atrium-models-backup.service" <<'UNIT'
[Unit]
Description=Copy Atrium's uploaded models

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/atrium-models-backup
# No ProtectSystem/ReadWritePaths: they mount the two folders apart, and a hard link can't cross mounts.
NoNewPrivileges=yes
PrivateNetwork=yes
UNIT
cat > "$ROOT/etc/systemd/system/atrium-models-backup.timer" <<'UNIT'
[Unit]
Description=Copy Atrium's uploaded models every hour

[Timer]
OnCalendar=hourly
RandomizedDelaySec=300
Persistent=true

[Install]
WantedBy=timers.target
UNIT
chmod 0644 "$ROOT"/etc/systemd/system/atrium-models-backup.{service,timer}
[[ -z "$ROOT" ]] || exit 0

systemctl daemon-reload
systemctl enable --now atrium-models-backup.timer
systemctl start atrium-models-backup.service
journalctl -u atrium-models-backup.service -n 5 --no-pager -o cat
echo "INSTALLED"
