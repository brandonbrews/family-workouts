#!/usr/bin/env bash
# Installs the Family Workouts Sonos helper on a Raspberry Pi (or any Linux box on the home Wi-Fi).
# Run it with:  bash <(curl -fsSL https://raw.githubusercontent.com/brandonbrews/family-workouts/main/sonos-bridge/install.sh)
# Run it again any time to update the helper or change the PIN.
set -euo pipefail
SRC="https://raw.githubusercontent.com/brandonbrews/family-workouts/main/sonos-bridge/bridge.py"
DIR="$HOME/family-workouts-sonos"
CFG="$HOME/.config/family-workouts-sonos.json"

command -v python3 >/dev/null || { echo "Python 3 is needed: sudo apt install -y python3"; exit 1; }
mkdir -p "$DIR" "$(dirname "$CFG")"
echo "Downloading the music helper..."
curl -fsSL "$SRC" -o "$DIR/bridge.py"

if [ ! -s "$CFG" ] || [ "${1:-}" = "--pin" ]; then
  read -r -s -p "Type the family workout PIN and press Enter: " PIN < /dev/tty; echo
  PIN="$PIN" python3 -c 'import json,os,sys; json.dump({"pin": os.environ["PIN"]}, open(sys.argv[1], "w"))' "$CFG"
  chmod 600 "$CFG"
fi

echo "Looking for Sonos speakers (takes a few seconds)..."
python3 "$DIR/bridge.py" --list || true

echo "Setting it to start by itself whenever the Pi turns on..."
sudo tee /etc/systemd/system/family-workouts-sonos.service >/dev/null <<EOF
[Unit]
Description=Family Workouts Sonos helper
After=network-online.target
Wants=network-online.target

[Service]
User=$USER
ExecStart=/usr/bin/python3 $DIR/bridge.py
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now family-workouts-sonos.service
sudo systemctl restart family-workouts-sonos.service
sleep 5
echo
echo "Last few lines from the helper:"
sudo journalctl -u family-workouts-sonos.service -n 5 --no-pager || true
echo
echo "Done. Open the workout app, tap 🎵 Music, and pick a speaker and each person's music."
