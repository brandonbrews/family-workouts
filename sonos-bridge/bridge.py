#!/usr/bin/env python3
"""Sonos bridge for Family Workouts. Runs on the Raspberry Pi at home.

It keeps one connection open to the workout Worker (wss://.../sonos/bridge).
When someone starts a workout, the Worker sends {"op":"play","room":...,"favorite":...}
down that connection, and this script tells the Sonos speaker to play that
Sonos Favorite. It also reports the speakers ("rooms") and Sonos Favorites it can
see, so the app can show them in its Music settings.

Only Python's standard library is used, so there is nothing to install.
Settings live in ~/.config/family-workouts-sonos.json:
  {"pin": "1234",                      # the family PIN (required)
   "worker": "https://workout-log.brandonhorn.workers.dev",   # optional
   "speakers": ["192.168.1.40"],        # optional: only if speakers aren't found by themselves
   "shuffle": true}                     # optional: shuffle playlists (default true)
"""
import base64, hashlib, json, os, re, select, socket, ssl, sys, time, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from xml.sax.saxutils import escape

CONFIG = os.environ.get('SONOS_BRIDGE_CONFIG', os.path.expanduser('~/.config/family-workouts-sonos.json'))
DEFAULT_WORKER = 'https://workout-log.brandonhorn.workers.dev'


def log(*a):
    print(time.strftime('%Y-%m-%d %H:%M:%S'), *a, flush=True)


# ---------------------------------------------------------------- Sonos (UPnP/SOAP on port 1400)

SERVICES = {
    'AVTransport': '/MediaRenderer/AVTransport/Control',
    'ContentDirectory': '/MediaServer/ContentDirectory/Control',
    'ZoneGroupTopology': '/ZoneGroupTopology/Control',
}


class SonosError(Exception):
    pass


def soap(ip, service, action, args, port=1400):
    body = ''.join(f'<{k}>{escape(str(v))}</{k}>' for k, v in args)
    env = ('<?xml version="1.0" encoding="utf-8"?>'
           '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" '
           's:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body>'
           f'<u:{action} xmlns:u="urn:schemas-upnp-org:service:{service}:1">{body}</u:{action}>'
           '</s:Body></s:Envelope>').encode()
    req = urllib.request.Request(f'http://{ip}:{port}{SERVICES[service]}', data=env, method='POST', headers={
        'Content-Type': 'text/xml; charset="utf-8"',
        'SOAPACTION': f'"urn:schemas-upnp-org:service:{service}:1#{action}"'})
    try:
        with urllib.request.urlopen(req, timeout=6) as r:
            xml = r.read()
    except urllib.error.HTTPError as e:
        code = re.search(rb'<errorCode>(\d+)</errorCode>', e.read() or b'')
        raise SonosError(f'{action} failed (UPnP error {code.group(1).decode() if code else e.code})')
    out = {}
    for el in ET.fromstring(xml).iter():
        if el.tag.endswith(action + 'Response'):
            for child in el:
                out[child.tag.split('}')[-1]] = child.text or ''
    return out


def discover(extra_ips=(), wait=3):
    """Find Sonos players with SSDP. Returns a set of IP addresses."""
    ips = set(extra_ips)
    msg = ('M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 1\r\n'
           'ST: urn:schemas-upnp-org:device:ZonePlayer:1\r\n\r\n').encode()
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_UDP)
    try:
        s.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_TTL, 2)
        s.settimeout(0.5)
        for _ in range(2):
            s.sendto(msg, ('239.255.255.250', 1900))
        end = time.time() + wait
        while time.time() < end:
            try:
                data, (ip, _) = s.recvfrom(2048)
            except socket.timeout:
                continue
            if b'Sonos' in data or b'ZonePlayer' in data:
                ips.add(ip)
    except OSError as e:
        log('Speaker search failed:', e)
    finally:
        s.close()
    return ips


def topology(ip):
    """Rooms the household has: {room name: {"ip", "uuid", "coordinator_ip"}}."""
    state = soap(ip, 'ZoneGroupTopology', 'GetZoneGroupState', []).get('ZoneGroupState', '')
    rooms = {}
    for group in ET.fromstring(state).iter('ZoneGroup'):
        members = {}
        for m in group.findall('ZoneGroupMember'):  # satellites (surrounds, subs) are nested deeper and skipped
            if m.get('Invisible') == '1':
                continue
            host = urllib.parse.urlparse(m.get('Location', '')).hostname
            members[m.get('UUID')] = {'name': m.get('ZoneName'), 'ip': host, 'uuid': m.get('UUID')}
        coord = members.get(group.get('Coordinator'))
        for m in members.values():
            rooms[m['name']] = {'ip': m['ip'], 'uuid': m['uuid'],
                                'coordinator_ip': coord['ip'] if coord else m['ip'],
                                'coordinator_uuid': coord['uuid'] if coord else m['uuid']}
    return rooms


DIDL = {'dc': 'http://purl.org/dc/elements/1.1/', 'upnp': 'urn:schemas-upnp-org:metadata-1-0/upnp/',
        'r': 'urn:schemas-rinconnetworks-com:metadata-1-0/', 'd': 'urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/'}


def favorites(ip):
    """Sonos Favorites (the ones made in the Sonos app): {title: {"uri", "meta"}}."""
    res = soap(ip, 'ContentDirectory', 'Browse', [('ObjectID', 'FV:2'), ('BrowseFlag', 'BrowseDirectChildren'),
               ('Filter', '*'), ('StartingIndex', 0), ('RequestedCount', 200), ('SortCriteria', '')])
    favs = {}
    for item in ET.fromstring(res.get('Result') or '<DIDL-Lite/>').findall('d:item', DIDL):
        title = item.findtext('dc:title', '', DIDL).strip()
        favs[title] = {'uri': item.findtext('d:res', '', DIDL), 'meta': item.findtext('r:resMD', '', DIDL)}
    return favs


QUEUE_TYPES = ('x-rincon-cpcontainer:', 'x-rincon-playlist:', 'file:///jffs/settings/savedqueues.rsq')


def play_favorite(room, fav, shuffle=True):
    ip, uuid = room['coordinator_ip'], room['coordinator_uuid']
    if fav['uri'].startswith(QUEUE_TYPES) or fav['uri'] == '':
        # Playlists and albums go into the queue, like tapping the favorite in the Sonos app.
        soap(ip, 'AVTransport', 'RemoveAllTracksFromQueue', [('InstanceID', 0)])
        soap(ip, 'AVTransport', 'AddURIToQueue', [('InstanceID', 0), ('EnqueuedURI', fav['uri']),
             ('EnqueuedURIMetaData', fav['meta']), ('DesiredFirstTrackNumberEnqueued', 0), ('EnqueueAsNext', 0)])
        soap(ip, 'AVTransport', 'SetAVTransportURI', [('InstanceID', 0), ('CurrentURI', f'x-rincon-queue:{uuid}#0'),
             ('CurrentURIMetaData', '')])
        try:
            soap(ip, 'AVTransport', 'SetPlayMode', [('InstanceID', 0), ('NewPlayMode', 'SHUFFLE' if shuffle else 'REPEAT_ALL')])
        except SonosError:
            pass
    else:
        # Stations and single tracks play directly.
        soap(ip, 'AVTransport', 'SetAVTransportURI', [('InstanceID', 0), ('CurrentURI', fav['uri']),
             ('CurrentURIMetaData', fav['meta'])])
    soap(ip, 'AVTransport', 'Play', [('InstanceID', 0), ('Speed', 1)])


def transport(room, action):
    try:
        args = [('InstanceID', 0)] + ([('Speed', 1)] if action == 'Play' else [])
        soap(room['coordinator_ip'], 'AVTransport', action, args)
    except SonosError as e:
        if '701' not in str(e):   # 701 = already paused/stopped: that's fine
            raise


class Household:
    def __init__(self, cfg):
        self.cfg, self.rooms, self.favs, self.at = cfg, {}, {}, 0

    def refresh(self, force=False):
        # Every 5 minutes; if nothing was found, try again each minute.
        if not force and time.time() - self.at < (300 if self.rooms else 60):
            return
        self.at = time.time()
        for ip in sorted(discover(self.cfg.get('speakers', []))):
            try:
                self.rooms, self.favs = topology(ip), favorites(ip)
                return
            except Exception as e:
                log(f'Speaker {ip} did not answer:', e)
        if not self.rooms:
            log('No Sonos speakers found. Is the Pi on the same Wi-Fi as the speakers?')

    def status(self):
        return {'op': 'status', 'rooms': sorted(self.rooms), 'favorites': sorted(self.favs)}

    def room(self, name):
        if name not in self.rooms:
            self.refresh(force=True)
        if name not in self.rooms:
            raise SonosError(f'No speaker named "{name}"')
        return self.rooms[name]

    def handle(self, cmd):
        op = cmd.get('op')
        if op == 'refresh':
            self.refresh(force=True)
            return 'Updated the speaker list'
        room = self.room(cmd.get('room') or '')
        if op == 'play':
            name = cmd.get('favorite') or ''
            if name not in self.favs:
                self.refresh(force=True)
            if name not in self.favs:
                raise SonosError(f'No Sonos Favorite named "{name}"')
            play_favorite(room, self.favs[name], self.cfg.get('shuffle', True))
            return f'Playing {name} on {cmd["room"]}'
        if op in ('pause', 'resume'):
            transport(room, 'Pause' if op == 'pause' else 'Play')
            return ('Paused ' if op == 'pause' else 'Playing on ') + cmd['room']
        raise SonosError(f'Unknown command {op}')


# ---------------------------------------------------------------- WebSocket client (RFC 6455, text frames only)

class WS:
    def __init__(self, url, headers):
        u = urllib.parse.urlparse(url)
        port = u.port or (443 if u.scheme == 'wss' else 80)
        raw = socket.create_connection((u.hostname, port), timeout=15)
        self.sock = ssl.create_default_context().wrap_socket(raw, server_hostname=u.hostname) if u.scheme == 'wss' else raw
        key = base64.b64encode(os.urandom(16)).decode()
        lines = [f'GET {u.path or "/"}{"?" + u.query if u.query else ""} HTTP/1.1', f'Host: {u.netloc}',
                 'Upgrade: websocket', 'Connection: Upgrade', f'Sec-WebSocket-Key: {key}', 'Sec-WebSocket-Version: 13',
                 'User-Agent: family-workouts-sonos-bridge'] + [f'{k}: {v}' for k, v in headers.items()]
        self.sock.sendall(('\r\n'.join(lines) + '\r\n\r\n').encode())
        head = b''
        while b'\r\n\r\n' not in head:
            chunk = self.sock.recv(1)
            if not chunk:
                raise ConnectionError('Connection closed during handshake')
            head += chunk
        status = head.split(b'\r\n', 1)[0].decode(errors='replace')
        if ' 101 ' not in status + ' ':
            raise ConnectionError(status + (' (check the PIN in the settings file)' if ' 401' in status else ''))
        accept = base64.b64encode(hashlib.sha1((key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').encode()).digest()).decode()
        if accept.encode() not in head:
            raise ConnectionError('Bad WebSocket handshake')
        self.buf = b''

    def _send(self, opcode, data):
        n, mask = len(data), os.urandom(4)
        hdr = bytes([0x80 | opcode]) + (bytes([0x80 | n]) if n < 126 else
              bytes([0x80 | 126]) + n.to_bytes(2, 'big') if n < 65536 else bytes([0x80 | 127]) + n.to_bytes(8, 'big'))
        self.sock.sendall(hdr + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

    def send(self, obj):
        self._send(0x1, (obj if isinstance(obj, str) else json.dumps(obj)).encode())

    def _read(self, n):
        while len(self.buf) < n:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise ConnectionError('Connection closed')
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def recv(self, timeout):
        """Next text message, or None if nothing arrives within `timeout` seconds."""
        pending = self.sock.pending() if isinstance(self.sock, ssl.SSLSocket) else 0
        if not self.buf and not pending and not select.select([self.sock], [], [], timeout)[0]:
            return None
        msg = b''
        while True:
            b0, b1 = self._read(2)
            n = b1 & 0x7F
            if n == 126:
                n = int.from_bytes(self._read(2), 'big')
            elif n == 127:
                n = int.from_bytes(self._read(8), 'big')
            mask = self._read(4) if b1 & 0x80 else None
            data = self._read(n)
            if mask:
                data = bytes(b ^ mask[i % 4] for i, b in enumerate(data))
            op = b0 & 0x0F
            if op == 0x8:
                raise ConnectionError('Server closed the connection')
            if op == 0x9:
                self._send(0xA, data)
                continue
            if op == 0xA:
                continue
            msg += data
            if b0 & 0x80:
                return msg.decode()

    def close(self):
        try:
            self._send(0x8, b'')
            self.sock.close()
        except OSError:
            pass


# ---------------------------------------------------------------- main loop

def run(cfg):
    home = Household(cfg)
    url = re.sub(r'^http', 'ws', cfg.get('worker', DEFAULT_WORKER).rstrip('/')) + '/sonos/bridge'
    delay = 2
    while True:
        try:
            home.refresh()
            ws = WS(url, {'X-Pin': cfg['pin']})
            log('Connected to', url, '| speakers:', ', '.join(sorted(home.rooms)) or 'none yet',
                '| favorites:', len(home.favs))
            delay = 2
            ws.send(home.status())
            last_rx, last_ping, sent_status = time.time(), time.time(), home.status()
            while True:
                text = ws.recv(timeout=5)
                now = time.time()
                if text is not None:
                    last_rx = now
                    if text == 'pong':
                        continue
                    cmd = json.loads(text)
                    try:
                        msg, ok = home.handle(cmd), True
                    except Exception as e:
                        msg, ok = str(e), False
                    log(('OK: ' if ok else 'Problem: ') + msg)
                    if home.status() != sent_status:   # report new speakers/favorites before answering
                        sent_status = home.status()
                        ws.send(sent_status)
                    ws.send({'op': 'result', 'id': cmd.get('id'), 'ok': ok, 'message': msg})
                if now - last_ping > 30:
                    ws.send('ping')            # answered by the Worker without waking it up
                    last_ping = now
                if now - last_rx > 75:
                    raise ConnectionError('No answer from the Worker for a while')
                home.refresh()                 # every 5 minutes; picks up new favorites and speakers
                if home.status() != sent_status:
                    sent_status = home.status()
                    ws.send(sent_status)
        except KeyboardInterrupt:
            return
        except Exception as e:
            log('Connection problem:', e, f'- trying again in {delay}s')
            try:
                ws.close()
            except Exception:
                pass
            time.sleep(delay)
            delay = min(delay * 2, 60)


def main():
    try:
        with open(CONFIG) as f:
            cfg = json.load(f)
    except FileNotFoundError:
        sys.exit(f'Settings file not found: {CONFIG}\nRun the installer again, or create it with {{"pin": "your family PIN"}}')
    if not cfg.get('pin'):
        sys.exit(f'Add your family PIN to {CONFIG}')
    if '--list' in sys.argv:            # quick check: what can the Pi see?
        home = Household(cfg)
        home.refresh(force=True)
        print('Speakers:', ', '.join(sorted(home.rooms)) or 'none found')
        print('Sonos Favorites:', ', '.join(sorted(home.favs)) or 'none found')
        return
    run(cfg)


if __name__ == '__main__':
    main()
