#!/usr/bin/env python3
"""
The Geiss mixer: a page for mixing modes, shapes of line, lights and speed. Since
Glasshouse 0.199 its dashboard has settings for all of that. An older one has none
for the modes and shapes, and one before 0.197 none at all.

    python3 mixer.py --tv 192.168.1.20 --key ~/.ssh/id_rsa

Once is enough for those two: they are kept in ~/.config/geiss-mixer.json. The page
is then at http://localhost:8765, and at this computer's address for a phone on the
same network. Nothing has to keep running for the TV to go on showing the mix.

To set one, it copies ../geiss to the TV over SSH with the mix as its option "My
mix". Where that is picked already, and Glasshouse is 0.197 or newer, Geiss follows
by itself, also while it shows. Otherwise the mixer closes a screen saver that is
showing and picks the option through Glasshouse. It never starts one: the TV does
that by itself when idle. Picked in the dashboard while one shows, an option is
opened by Glasshouse outside the TV's own screen saver mode, which can leave the TV
refusing them all until it is restarted.

Python 3.9 or later, and nothing but its standard library.
"""
import argparse
import hashlib
import http.server
import io
import ipaddress
import json
import os
import re
import socket
import subprocess
import tarfile
import threading
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
SAVER = os.path.join(HERE, "..", "geiss")
CONFIG = os.path.expanduser(os.environ.get("GEISS_MIXER_CONFIG", "~/.config/geiss-mixer.json"))
SAVERS_ON_TV = "/var/lib/tvweb/screensavers"
PAGES = {
    "/": (os.path.join(HERE, "index.html"), "text/html; charset=utf-8"),
    "/geiss/preview.html": (os.path.join(SAVER, "preview.html"), "text/html; charset=utf-8"),
    "/geiss/preview.js": (os.path.join(SAVER, "preview.js"), "text/javascript; charset=utf-8"),
    "/geiss/geiss.js": (os.path.join(SAVER, "geiss.js"), "text/javascript; charset=utf-8"),
    "/geiss/shaders.js": (os.path.join(SAVER, "shaders.js"), "text/javascript; charset=utf-8"),
}


class Trouble(Exception):
    """Something to tell the person at the page."""


# ---- a mix, as the page has it and as geiss.js reads it

COLOR = re.compile(r"^(?!000)[0-9a-f]{3}\Z")


# What some modes have a choice of, by the name of the setting: whose, and up to what.
OWN = (("zoom", 1, 3), ("spread", 9, 3), ("petals", 15, 6))


def read_value(value):
    """The mix an option's value stands for, with the settings changed since. read() in geiss.js is the other reader."""
    value, *pairs = str(value).split("&")
    changed = dict(pair.split("=", 1) for pair in pairs if "=" in pair)
    parts = value.split("-") + ["", "", ""]
    lists = [[int(n) for n in part.split(".") if n.isdigit()] for part in parts[:3]]
    number, modes, styles = (lists[0] or [0])[0], lists[0][1:], lists[1]
    size, spin = (lists[2] + [0, 0])[:2]
    if number % 100:
        modes.append(number % 100)
    if number % 10000 // 1000:
        styles.append(number % 10000 // 1000)
    lights = number // 10000 % 8

    def either(key, most, own):
        given = changed.get(key, "")
        return int(given) if re.match(r"^[0-9]{1,2}\Z", given) and int(given) <= most else own
    if "modes" in changed:
        modes = [int(n) for n in changed["modes"].split(",") if n.isdigit()]
    if "waves" in changed:
        styles = [int(n) for n in changed["waves"].split(",") if n.isdigit()]
    colors = [c for c in parts[3].split(".") if COLOR.match(c)]
    many = either("colors", 4, len(colors))
    if changed:
        own = [short(field["default"][1:]) for field in manifest()["settings"] if field["type"] == "color"]
        colors = [short(changed.get("color%d" % (i + 1), "")) or c for i, c in enumerate(colors + own[len(colors):])]
    return {"modes": sorted(m for m in set(modes) if 1 <= m <= 26), "lines": sorted(s for s in set(styles) if 1 <= s <= 6),
            "sparks": bool(either("sparks", 1, lights & 1)), "glow": bool(either("glow", 1, lights & 2)),
            "grid": bool(either("grid", 1, lights & 4)), "smooth": bool(either("smooth", 1, number % 1000 >= 100)),
            "size": either("rings", 3, size if size <= 3 else 0), "spin": either("spin", 5, spin if spin <= 5 else 0),
            "colors": colors[:many], "rgb": bool(either("rgb", 1, 0)), "pace": either("colorspeed", 2, 0),
            **{key: 0 if key == "petals" and either(key, most, 0) == 1 else either(key, most, 0) for key, _, most in OWN}}


def short(color):
    """"ff8800" as "f80", the sixteen steps of each part that a mix can hold, or None."""
    if not re.match(r"^[0-9a-f]{6}\Z", color):
        return None
    near = "".join("%x" % round(int(color[i:i + 2], 16) / 17) for i in (0, 2, 4))
    return near if COLOR.match(near) else None


def write_value(mix):
    """And back. Takes only what a mix can hold, as it goes into a file on the TV."""
    def chosen(name, most):
        numbers = mix.get(name, [])
        if not isinstance(numbers, list) or any(type(n) is not int or not 1 <= n <= most for n in numbers):
            raise Trouble("That mix has a choice Geiss doesn't know.")
        return [] if len(set(numbers)) == most else sorted(set(numbers))
    modes, lines = chosen("modes", 26), chosen("lines", 6)
    lights = (1 if mix.get("sparks") else 0) + (2 if mix.get("glow") else 0) + (4 if mix.get("grid") else 0)
    head = ".".join(str(n) for n in [lights * 10000 + (100 if mix.get("smooth") else 0)] + modes)
    size, spin = mix.get("size", 0), mix.get("spin", 0)
    if type(size) is not int or type(spin) is not int or not 0 <= size <= 3 or not 0 <= spin <= 5:
        raise Trouble("That mix has a choice Geiss doesn't know.")
    # Only where ripples was asked for.
    rings = "%d.%d" % (size, spin) if 8 in modes and (size or spin) else ""
    colors = mix.get("colors", [])
    if not isinstance(colors, list) or len(colors) > 4 or any(not isinstance(c, str) or not COLOR.match(c) for c in colors):
        raise Trouble("That mix has a color Geiss doesn't know.")
    value = "-".join([head, ".".join(str(n) for n in lines), rings, ".".join(colors)]).rstrip("-")
    # The rest goes behind it as the dashboard's settings do.
    if mix.get("rgb"):
        value += "&rgb=1"
    if mix.get("pace", 0) not in (0, 1, 2) or type(mix.get("pace", 0)) is not int:
        raise Trouble("That mix has a choice Geiss doesn't know.")
    if mix.get("pace"):
        value += "&colorspeed=%d" % mix["pace"]
    for key, mode, most in OWN:
        chosen_one = mix.get(key, 0)
        if type(chosen_one) is not int or not 0 <= chosen_one <= most or (key == "petals" and chosen_one == 1):
            raise Trouble("That mix has a choice Geiss doesn't know.")
        if chosen_one and mode in modes:
            value += "&%s=%d" % (key, chosen_one)
    if len(value) > 100:
        raise Trouble("That's more than one mix can hold. Untick a few modes, or tick them all.")
    return value


def start_values(mix):
    """What the dashboard shows Geiss's settings at for this mix."""
    start = {key: True for key in ("smooth", "sparks", "glow", "grid", "rgb") if mix[key]}
    for key, chosen in (("modes", mix["modes"]), ("waves", mix["lines"])):
        if chosen:
            start[key] = [str(n) for n in chosen]
    for key, name in (("rings", "size"), ("spin", "spin"), ("zoom", "zoom"), ("spread", "spread"), ("petals", "petals"),
                      ("colorspeed", "pace")):
        if mix[name]:
            start[key] = str(mix[name])
    if mix["colors"]:
        start["colors"] = str(len(mix["colors"]))
    for i, color in enumerate(mix["colors"]):
        start["color%d" % (i + 1)] = "#" + "".join(c * 2 for c in color)
    return start


def manifest():
    with open(os.path.join(SAVER, "saver.json"), encoding="utf-8") as f:
        return json.load(f)


def options():
    return manifest()["choices"]["options"]


def mode_names():
    names = {}
    for option in options():
        if option["value"].isdigit() and 1 <= int(option["value"]) <= 26:
            names[int(option["value"])] = option["name"].split(" ", 1)[1]
    return [{"id": n, "name": names[n]} for n in sorted(names)]


# ---- the TV

class TV:
    def __init__(self, address, key, port=8080, ssh="ssh"):
        self.address, self.key, self.port, self.ssh = address, key, port, ssh
        self.setting = threading.Lock()

    def ask(self, path, body=None, timeout=6):
        request = urllib.request.Request("http://%s:%d%s" % (self.address, self.port, path),
                                         None if body is None else json.dumps(body).encode(), {"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(request, timeout=timeout) as answer:
                return json.loads(answer.read())
        except urllib.error.HTTPError as e:
            raise Trouble("Glasshouse on the TV said no (%d)." % e.code)
        except (OSError, ValueError):
            raise Trouble("Can't reach Glasshouse on the TV. Is the TV on?")

    def run(self, command, data=None, terminal=False):
        words = [self.ssh, "-o", "BatchMode=yes", "-o", "ConnectTimeout=8"]
        if self.key:
            words += ["-i", self.key]
        # luna-send answers only on a terminal.
        words += (["-tt"] if terminal else []) + ["root@" + self.address, command]
        try:
            done = subprocess.run(words, input=data, stdin=subprocess.DEVNULL if data is None else None,
                                  stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=40)
        except (OSError, subprocess.TimeoutExpired):
            raise Trouble("Can't log in to the TV over SSH.")
        if done.returncode and not terminal:
            raise Trouble("Can't log in to the TV over SSH, or it refused the files.")
        return done.stdout.decode("utf-8", "replace")

    def power(self):
        """What the TV itself says: "Active", "Screen Saver" and so on, or "busy" between two of them."""
        text = self.run("luna-send -n 1 -f luna://com.webos.service.tvpower/power/getPowerState '{}'", terminal=True)
        state = re.search(r'"state"\s*:\s*"([^"]+)"', text)
        if not state:
            raise Trouble("The TV didn't say what state it is in, so nothing was changed.")
        return "busy" if '"processing"' in text else state.group(1)

    def now(self):
        stats = self.ask("/api/stats")
        return {"showing": bool(stats.get("screenSaver")), "saver": stats.get("screensaverMode"),
                "choice": stats.get("screensaverChoice"), "brightness": stats.get("screensaverBrightness") or 65}

    def settings(self):
        """Geiss's settings as Glasshouse has them, {"fields", "value"}, or None from one older than 0.197."""
        for saver in self.ask("/api/screensaver").get("modes") or []:
            if saver.get("id") == "user-geiss":
                return saver.get("settings")
        return None

    def forget_changes(self, value):
        """
        Puts the dashboard's settings back to the mix's own, as they would go before it. Glasshouse then gives Geiss
        the mix anew, and one that is showing goes on with it. Never while the TV is between two states.
        """
        kept = self.settings()
        if not kept:
            return False
        answer = self.ask("/api/control", {"action": "screensaverSettings", "value": {
            "saver": "user-geiss", "values": {field["key"]: None for field in kept["fields"]}}}, 25)
        if not answer.get("ok") or (self.settings() or {}).get("value") != value:
            raise Trouble("The TV has the mix, but Glasshouse didn't take it: %s" % (answer.get("error") or "no reason given"))
        return True

    def copy(self, value):
        """The screen saver's folder with this mix in it. One that is showing runs from a copy of its own."""
        files = {}
        for name in sorted(os.listdir(SAVER)):
            path = os.path.join(SAVER, name)
            if name.startswith(".") or not os.path.isfile(path):
                continue
            with open(path, "rb") as f:
                files[name] = f.read()
        saver = json.loads(files["saver.json"])
        mine = [option for option in saver["choices"]["options"] if option["id"] == "mix"]
        if len(mine) != 1:
            raise Trouble("saver.json has no option to put the mix in.")
        mine[0].update(value=value, settings=start_values(read_value(value)))
        files["saver.json"] = json.dumps(saver, ensure_ascii=False, indent=1).encode("utf-8")
        packed = io.BytesIO()
        with tarfile.open(fileobj=packed, mode="w", format=tarfile.USTAR_FORMAT) as tar:
            for name, content in files.items():
                entry = tarfile.TarInfo("geiss/" + name)
                entry.size, entry.mode, entry.mtime = len(content), 0o644, int(time.time())
                tar.addfile(entry, io.BytesIO(content))
        answer = self.run("mkdir -p %s && cd %s && tar -xf - && chown -R root:root geiss && chmod 755 geiss && cd geiss && md5sum *"
                          % (SAVERS_ON_TV, SAVERS_ON_TV), packed.getvalue())
        there = dict(reversed(line.split(None, 1)) for line in answer.splitlines() if len(line.split(None, 1)) == 2)
        if any(there.get(name) != hashlib.md5(content).hexdigest() for name, content in files.items()):
            raise Trouble("The copy on the TV came out different, so it wasn't picked. Try again.")

    def close(self):
        """Closes a screen saver that is showing, as a button on the remote would."""
        if not self.now()["showing"]:
            return False
        self.ask("/api/control", {"action": "screensaver"}, 20)
        for _ in range(12):
            time.sleep(self.pause)
            if not self.now()["showing"]:
                return True
        raise Trouble("The screen saver on the TV didn't close. Press a button on the remote, then try again.")

    pause = 1

    def set(self, mix):
        value = write_value(mix)
        if not self.setting.acquire(blocking=False):
            raise Trouble("Still busy with the last one.")
        try:
            before = self.now()
            state = self.power()
            if state not in ("Active", "Screen Saver", "busy"):
                raise Trouble("The TV is off. Turn it on, then try again.")
            self.copy(value)
            if before["saver"] == "user-geiss" and before["choice"] == "mix" and self.settings():
                for _ in range(10):
                    if state != "busy":
                        self.forget_changes(value)
                        return {"ok": True, "closed": False, "live": before["showing"], "value": value}
                    time.sleep(self.pause)
                    state = self.power()
                raise Trouble("The TV is busy with its screen saver. Try again in a moment.")
            closed = self.close()
            # Never while the TV is between two states, nor with a screen saver up.
            for _ in range(10):
                state = self.power()
                if state == "Active" and not self.now()["showing"]:
                    break
                time.sleep(self.pause)
            else:
                raise Trouble("The TV is busy with its screen saver. Press a button on the remote, then try again.")
            answer = self.ask("/api/control", {"action": "screensaverMode", "value": {
                "mode": "user-geiss", "brightness": before["brightness"], "choice": "mix"}}, 25)
            after = self.now()
            if not answer.get("ok") or after["saver"] != "user-geiss" or after["choice"] != "mix":
                raise Trouble("The TV has the mix, but Glasshouse didn't pick it: %s" % (answer.get("error") or "no reason given"))
            self.forget_changes(value)
            return {"ok": True, "closed": closed, "live": False, "value": value}
        finally:
            self.setting.release()


# ---- the page

def config():
    try:
        with open(CONFIG, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def keep(**changes):
    kept = dict(config(), **changes)
    os.makedirs(os.path.dirname(CONFIG), exist_ok=True)
    with open(CONFIG, "w", encoding="utf-8") as f:
        json.dump(kept, f, indent=2)


def from_here(host):
    """Whether a request's Host is an address or a local name, and not a website that points here."""
    name = re.sub(r":\d+$", "", host or "").strip("[]").lower()
    try:
        return ipaddress.ip_address(name).is_private
    except ValueError:
        return name == "localhost" or name.endswith(".local")


class Page(http.server.BaseHTTPRequestHandler):
    tv = None
    protocol_version = "HTTP/1.1"

    def answer(self, status, body, kind="application/json"):
        body = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.partition("?")[0]
        if not from_here(self.headers.get("Host")):
            return self.answer(403, {"error": "Not from here."})
        if path in PAGES:
            with open(PAGES[path][0], "rb") as f:
                return self.answer(200, f.read(), PAGES[path][1])
        if path == "/mix":
            kept = config().get("mix")
            picked = {"modes": mode_names(), "mix": read_value(kept or "70100")}
            try:
                now = self.tv.now()
                if now["saver"] == "user-geiss":
                    now["settings"] = self.tv.settings()
                    value = now["settings"]["value"] if now["settings"] else None
                    if not value and now["choice"] != "mix":
                        value = next((o["value"] for o in options() if o["id"] == now["choice"]), None)
                    picked["mix"] = read_value(value) if value else picked["mix"]
                picked["tv"] = now
            except Trouble as e:
                picked["trouble"] = str(e)
            return self.answer(200, picked)
        self.answer(404, {"error": "Nothing here."})

    def do_POST(self):
        # The header is one that another website's page cannot send here.
        length = self.headers.get("Content-Length") or ""
        if not from_here(self.headers.get("Host")) or self.headers.get("X-Geiss-Mixer") != "1" or not length.isdigit() or int(length) > 4000:
            self.close_connection = True
            return self.answer(403, {"error": "Not from here."})
        body = self.rfile.read(int(length))
        if self.path != "/mix":
            return self.answer(404, {"error": "Nothing here."})
        try:
            mix = json.loads(body)
            if not isinstance(mix, dict):
                raise ValueError
            done = self.tv.set(mix)
            keep(mix=done["value"])
            self.answer(200, done)
        except ValueError:
            self.answer(400, {"error": "That isn't a mix."})
        except Trouble as e:
            self.answer(502, {"error": str(e)})

    def log_message(self, *_):
        pass


def main():
    kept = config()
    ask = argparse.ArgumentParser(description="A page for mixing what Geiss shows on the TV.")
    ask.add_argument("--tv", help="the TV's address", default=kept.get("tv"))
    ask.add_argument("--key", help="the SSH key that logs in to it as root", default=kept.get("key"))
    ask.add_argument("--port", type=int, default=8765)
    ask.add_argument("--only-here", action="store_true", help="for this computer alone, not for a phone")
    given = ask.parse_args()
    if not given.tv or not re.match(r"^[A-Za-z0-9][A-Za-z0-9.-]*$", given.tv):
        ask.error("where is the TV? Give its address once with --tv")
    keep(tv=given.tv, key=os.path.abspath(os.path.expanduser(given.key)) if given.key else None)
    Page.tv = TV(given.tv, config()["key"])
    try:
        server = http.server.ThreadingHTTPServer(("127.0.0.1" if given.only_here else "", given.port), Page)
    except OSError:
        raise SystemExit("Port %d is taken. The mixer may be running already: http://localhost:%d" % (given.port, given.port))
    print("Geiss mixer: http://localhost:%d" % given.port, flush=True)
    if not given.only_here:
        print("On a phone:  http://%s:%d" % (re.sub(r"\.local$", "", socket.gethostname()) + ".local", given.port), flush=True)
    print("Press Control-C to stop it. The TV keeps the last mix.", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
