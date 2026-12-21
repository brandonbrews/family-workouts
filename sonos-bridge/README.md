# Sonos music for workouts

Each person picks a Sonos Favorite (for example an Amazon Music playlist). When they start a workout,
it plays on the family speaker; it pauses when the workout ends or they quit.

How it fits together:

    phone / TV app  --HTTPS-->  workout-log Worker (SonosHub)  <--WebSocket--  bridge.py on the Pi  --LAN-->  Sonos

The Pi opens the connection outward, so nothing on the home network is exposed and any phone works,
at home or not. `bridge.py` uses only Python's standard library.

## Set up

1. In the Sonos app, open each playlist you want and choose **Add to Sonos Favorites**.
2. Deploy the Worker (`npx wrangler deploy`); the first deploy creates the SonosHub Durable Object.
3. On the Pi: `bash <(curl -fsSL https://raw.githubusercontent.com/brandonbrews/family-workouts/main/sonos-bridge/install.sh)`
   and type the family PIN.
4. In the app, tap **🎵 Music**, pick the speaker and each person's favorite.

Useful on the Pi:

- `python3 ~/family-workouts-sonos/bridge.py --list` shows the speakers and favorites the Pi can see.
- `sudo journalctl -u family-workouts-sonos -f` shows what the helper is doing.
- If speakers aren't found by themselves, add their IPs to `~/.config/family-workouts-sonos.json`:
  `{"pin": "...", "speakers": ["192.168.1.40"]}`, then `sudo systemctl restart family-workouts-sonos`.
