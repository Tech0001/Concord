#!/usr/bin/env bash
# Install Concord locally into ~/.local/opt/concord with a desktop launcher entry.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "$(uname -s)" != Linux ]]; then
  echo 'This installer currently supports Linux.' >&2
  exit 1
fi
# Default to the newest AppImage bundle, whatever version it carries.
image="${1:-$(ls -t desktop/src-tauri/target/release/bundle/appimage/*.AppImage 2>/dev/null | head -n 1)}"
if [[ ! -f "$image" ]]; then
  echo 'Build first with: pnpm --dir desktop package' >&2
  exit 1
fi
app_dir="$HOME/.local/opt/concord"
data_dir="${XDG_DATA_HOME:-$HOME/.local/share}"
mkdir -p "$app_dir" "$data_dir/applications" "$data_dir/icons/hicolor/scalable/apps"
staged_image="$(mktemp "$app_dir/.Concord.XXXXXX")"
trap 'rm -f "$staged_image"' EXIT
install -m 755 "$image" "$staged_image"
mv -f "$staged_image" "$app_dir/Concord.AppImage"
install -m 644 assets/brand/concord-icon.svg "$data_dir/icons/hicolor/scalable/apps/concord.svg"
# Desktop Entry quoted strings require escaping these characters, including $.
app_exec="$(python3 - "$app_dir/Concord.AppImage" <<'PY'
import sys
p = sys.argv[1]
for char in ('\\', '"', '`', '$'):
    p = p.replace(char, '\\' + char)
print('"' + p.replace('%', '%%') + '"')
PY
)"
cat > "$data_dir/applications/concord.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=Concord
GenericName=Research Archive
Comment=Local-first research archive for spoken-word media
Exec=$app_exec
Icon=concord
Terminal=false
Categories=AudioVideo;
Keywords=research;transcription;audio;video;notes;
StartupWMClass=concord
EOF
if command -v update-desktop-database >/dev/null; then
  update-desktop-database "$data_dir/applications"
fi
printf 'Installed Concord: %s\n' "$app_dir/Concord.AppImage"
