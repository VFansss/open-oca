#!/usr/bin/env python3
"""Open Oca's local orchestrator: one command builds, serves and runs the room server.

Python 3 standard library only. With no arguments it opens a menu; every entry is also a
subcommand:

  py build.py dev [--lan]                  Vite dev server (reloads on save) + room server (Bun, restarts on save)
  py build.py serve [--lan] [--watch]      build dist/, serve it, + room server; --watch rebuilds on save
  py build.py relay [--lan]                the room server alone
  py build.py build [--single]             dist/ (folder) or dist-single/ (one file)
  py build.py test [quick|unit|server|e2e|online|cloudflare|all]   (quick = unit + server)
  py build.py setup                        npm install for the game and for server/
  py build.py info                         tools, versions, and the addresses to open

local-packs.txt (git-ignored, one path per line, # for comments) lists packs of this machine,
zips or pack folders: dev and serve load them into the game at start, the last one chosen. A
folder is built first with `npm run pack` into .local-packs/. They are served under
/local-packs/ and never copied into dist/.
Set OPEN_OCA_LOCAL_PACKS_DIR to keep the list, built zips and index in an external directory.

--lan listens on every network of this machine (home network, Tailscale), not only on this
machine: the other devices open the printed address and join a room with its code. The game
finds the room server on the same host at port 8787 (src/play/relay.ts, relayBase).
Ctrl+C stops everything that was started.
"""

from __future__ import annotations

import argparse
import functools
import http.server
import json
import os
import pathlib
import shutil
import socket
import subprocess
import sys
import threading
import time
from typing import Callable, Sequence

ROOT = pathlib.Path(__file__).resolve().parent
SERVER = ROOT / "server"
DIST = ROOT / "dist"
LOCAL_PACKS_DIR = os.environ.get("OPEN_OCA_LOCAL_PACKS_DIR")
LOCAL_BUILT = (ROOT / LOCAL_PACKS_DIR).resolve() if LOCAL_PACKS_DIR else ROOT / ".local-packs"
LOCAL_PACKS = (LOCAL_BUILT if LOCAL_PACKS_DIR else ROOT) / "local-packs.txt"
LOCAL_INDEX = LOCAL_BUILT / "index.json"

RELAY_PORT = 8787  # LOCAL_RELAY_PORT in src/play/relay.ts
DEV_PORT = 5173
SERVE_PORT = 8080


class ToolError(RuntimeError):
    """Something this script needs is missing or failed; the message says what to do."""


# ---- tools ---------------------------------------------------------------------------------

def tool(name: str) -> str:
    """The full path of a command (npm is npm.cmd on Windows), or a ToolError saying how to get it."""
    found = shutil.which(name)
    if found:
        return found
    hints = {
        "npm": "install Node.js 24 (https://nodejs.org)",
        "npx": "install Node.js 24 (https://nodejs.org)",
        "bun": "install Bun 1.4.5+ (https://bun.sh)",
    }
    raise ToolError(f"'{name}' not found: {hints.get(name, 'install it and retry')}")


def version_of(name: str) -> str:
    """`<name> --version`, or 'missing'."""
    path = shutil.which(name)
    if not path:
        return "missing"
    try:
        out = subprocess.run([path, "--version"], capture_output=True, text=True, timeout=20)
        return (out.stdout or out.stderr).strip().splitlines()[0]
    except (OSError, subprocess.TimeoutExpired, IndexError):
        return "?"


def run(cmd: Sequence[str], cwd: pathlib.Path = ROOT, env: dict[str, str] | None = None) -> None:
    """Runs a command to its end; a ToolError when it fails."""
    print(f"[build.py] {' '.join(cmd)}  ({cwd.relative_to(ROOT) if cwd != ROOT else '.'})", flush=True)
    if subprocess.run(list(cmd), cwd=cwd, env={**os.environ, **(env or {})}).returncode != 0:
        raise ToolError(f"failed: {' '.join(cmd)}")


# ---- addresses -----------------------------------------------------------------------------

def lan_addresses() -> list[str]:
    """This machine's IPv4 addresses on its networks (not loopback)."""
    found: list[str] = []
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = str(info[4][0])
            if not ip.startswith("127.") and ip not in found:
                found.append(ip)
    except OSError:
        pass
    return found


def tailscale_names() -> list[str]:
    """This machine's Tailscale name (MagicDNS) and IPv4, when Tailscale is installed and up."""
    exe = shutil.which("tailscale")
    if not exe:
        return []
    names: list[str] = []
    try:
        status = subprocess.run([exe, "status", "--json"], capture_output=True, text=True, timeout=10)
        if status.returncode == 0:
            me = json.loads(status.stdout).get("Self", {})
            dns = str(me.get("DNSName", "")).rstrip(".")
            if dns:
                names.append(dns)
            names += [ip for ip in me.get("TailscaleIPs", []) if ":" not in ip]
    except (OSError, subprocess.TimeoutExpired, ValueError):
        pass
    return names


def page_urls(port: int, lan: bool) -> list[str]:
    """The addresses to open the game at: this machine, and with --lan every network's."""
    hosts = ["localhost"] + (tailscale_names() + lan_addresses() if lan else [])
    hosts = list(dict.fromkeys(hosts))  # once each, in order
    return [f"http://{h}:{port}/" for h in hosts]


def game_env(cloud: bool, local_packs: bool = False) -> dict[str, str]:
    """The game's build settings: rooms on this machine's server, or with --cloud on the one in
    data/config.json (network.relay_url, the Cloudflare Worker); with local packs, the game
    asks /local-packs/ for them at start."""
    env = {} if cloud else {"VITE_ROOM_SERVER": "local"}
    if local_packs:
        env["VITE_LOCAL_PACKS"] = "1"
    return env


# ---- local packs ---------------------------------------------------------------------------

def read_local_list(text: str, base: pathlib.Path = ROOT) -> list[pathlib.Path]:
    """The paths of local-packs.txt: one a line, blank lines and # comments skipped, quotes
    taken off, relative paths from the repository root."""
    paths: list[pathlib.Path] = []
    for line in text.splitlines():
        line = line.strip().strip('"').strip("'")
        if not line or line.startswith("#"):
            continue
        p = pathlib.Path(os.path.expandvars(os.path.expanduser(line)))
        paths.append(p if p.is_absolute() else base / p)
    return paths


def prepare_local_packs() -> bool:
    """Reads local-packs.txt, builds each pack folder into .local-packs/ with `npm run pack`,
    and writes .local-packs/index.json: the name each zip is served by and where it is.
    True when there is at least one pack to load. A path that is missing or a folder that does
    not build is said and skipped; the others still load."""
    if LOCAL_INDEX.exists():
        LOCAL_INDEX.unlink()
    if not LOCAL_PACKS.is_file():
        return False
    entries: list[dict[str, str]] = []
    for path in read_local_list(LOCAL_PACKS.read_text(encoding="utf-8"), LOCAL_PACKS.parent):
        name = f"{len(entries) + 1:02d}-{path.stem if path.suffix.lower() == '.zip' else path.name}.zip"
        if path.is_file() and path.suffix.lower() == ".zip":
            entries.append({"name": name, "path": str(path)})
        elif path.is_dir():
            LOCAL_BUILT.mkdir(exist_ok=True)
            out = LOCAL_BUILT / name
            try:
                run([tool("npm"), "run", "pack", "--", str(path), "--out", str(out)])
                entries.append({"name": name, "path": str(out)})
            except ToolError as e:
                say(f"[build.py] local pack skipped, it does not build: {path} ({e})")
        else:
            say(f"[build.py] local pack skipped, not a zip nor a folder: {path}")
    if not entries:
        return False
    LOCAL_BUILT.mkdir(exist_ok=True)
    LOCAL_INDEX.write_text(json.dumps(entries, indent=2), encoding="utf-8")
    say(f"[build.py] local packs to load ({len(entries)}): " + ", ".join(e["name"] for e in entries))
    return True


def local_pack_file(name: str) -> pathlib.Path | None:
    """The zip served as /local-packs/<name>, when .local-packs/index.json lists it."""
    try:
        entries = json.loads(LOCAL_INDEX.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    for e in entries:
        if e.get("name") == name:
            return pathlib.Path(e["path"])
    return None


def print_urls(port: int, lan: bool, cloud: bool = False) -> None:
    """Where to open the game, said once everything is ready."""
    urls = page_urls(port, lan)
    lines = ["", "[build.py] ============================================================",
             "[build.py] The game is ready. Open it at:"]
    lines += [f"    {url}" for url in urls]
    if lan:
        lines += ["[build.py] On the other devices open the same address with this machine's name, not localhost:",
                  "           the room link carries the address it was opened at. The code works anywhere."]
    lines += ["[build.py] Rooms on the server in data/config.json (network.relay_url)." if cloud else
              f"[build.py] Room server on port {RELAY_PORT} (monitor: /monitor with MONITOR_TOKEN in server/.env).",
              "[build.py] Ctrl+C stops everything.",
              "[build.py] ============================================================", ""]
    say("\n".join(lines))


def relay_line(line: str) -> bool:
    """Hides the room server's own "listening on 0.0.0.0" line: the addresses above say it better."""
    return "open-oca server on " not in line


# ---- ports -------------------------------------------------------------------------------

def port_free(port: int) -> bool:
    """True when nothing listens on `port` on any address of this machine."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        if os.name == "nt":
            # Windows lets a second server share a port unless it asks for it alone.
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)  # type: ignore[attr-defined]
        try:
            sock.bind(("0.0.0.0", port))
            return True
        except OSError:
            return False


def need_ports(*ports: int) -> None:
    """A ToolError naming every port already taken: another build.py is probably running."""
    busy = [p for p in ports if not port_free(p)]
    if busy:
        names = {RELAY_PORT: "room server", DEV_PORT: "Vite", SERVE_PORT: "page"}
        which = ", ".join(f"{p} ({names.get(p, 'page')})" for p in busy)
        raise ToolError(f"port {which} already in use: is another 'py build.py' (or the server) running? "
                        "Stop it with Ctrl+C in its window, or use --port for the page.")


# ---- processes -----------------------------------------------------------------------------

OUT = threading.Lock()


def say(text: str) -> None:
    """Prints whole lines, never in the middle of another process's line."""
    with OUT:
        print(text, flush=True)


class Group:
    """Long-running processes started together and stopped together. Their output passes
    through this script, line by line, so it can say when the game is ready and where."""

    def __init__(self) -> None:
        self.procs: list[tuple[str, subprocess.Popen[str]]] = []

    def start(self, name: str, cmd: Sequence[str], cwd: pathlib.Path = ROOT, env: dict[str, str] | None = None,
              on_line: Callable[[str], bool] | None = None) -> None:
        """Starts `cmd`. `on_line` sees each output line first; False hides it."""
        say(f"[build.py] starting {name}: {' '.join(cmd)}")
        proc = subprocess.Popen(list(cmd), cwd=cwd, env={**os.environ, "FORCE_COLOR": "1", **(env or {})},
                                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                                encoding="utf-8", errors="replace", bufsize=1)
        self.procs.append((name, proc))

        def pump() -> None:
            for line in proc.stdout or []:
                line = line.rstrip("\r\n")
                if on_line is None or on_line(line):
                    say(line)

        threading.Thread(target=pump, daemon=True).start()

    def wait(self) -> int:
        """Waits until Ctrl+C or until one process exits; then stops the rest."""
        try:
            while True:
                for name, proc in self.procs:
                    if proc.poll() is not None:
                        print(f"\n[build.py] {name} exited ({proc.returncode}): stopping the rest.", flush=True)
                        return proc.returncode or 1
                time.sleep(0.5)
        except KeyboardInterrupt:
            print("\n[build.py] stopping...", flush=True)
            return 0
        finally:
            self.stop()

    def stop(self) -> None:
        for _, proc in self.procs:
            if proc.poll() is not None:
                continue
            if os.name == "nt":
                # npm and npx start their tool as a child: the whole tree must go.
                subprocess.run(["taskkill", "/PID", str(proc.pid), "/T", "/F"], capture_output=True)
            else:
                proc.terminate()
        for _, proc in self.procs:
            try:
                proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                proc.kill()


def start_relay(group: Group, lan: bool, watch: bool) -> None:
    """The room server, server/'s Bun adapter; its settings (MONITOR_TOKEN) from server/.env."""
    bun = tool("bun")
    cmd = [bun, "--watch", "src/bun/main.ts"] if watch else [bun, "src/bun/main.ts"]
    group.start("room server", cmd, cwd=SERVER, env={"HOST": "0.0.0.0" if lan else "127.0.0.1", "PORT": str(RELAY_PORT)},
                on_line=relay_line)


class ExclusiveServer(http.server.ThreadingHTTPServer):
    """Refuses a port another server holds (http.server would share it on Windows)."""

    allow_reuse_address = False


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    """Serves dist/ asking the browser to check each file again, so a rebuild shows on reload; one log line per error only."""

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_GET(self) -> None:
        """/local-packs/index.json and its zips come from .local-packs/index.json, not from dist/."""
        path = self.path.split("?", 1)[0]
        if not path.startswith("/local-packs/"):
            return super().do_GET()
        name = path[len("/local-packs/"):]
        if name == "index.json":
            body = json.dumps([e["name"] for e in json.loads(LOCAL_INDEX.read_text(encoding="utf-8"))]).encode() \
                if LOCAL_INDEX.is_file() else b"[]"
            kind = "application/json"
        else:
            file = local_pack_file(name)
            if file is None or not file.is_file():
                return self.send_error(404)
            body, kind = file.read_bytes(), "application/zip"
        self.send_response(200)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_request(self, code: int | str = "-", size: int | str = "-") -> None:
        if str(code).startswith(("4", "5")):
            super().log_request(code, size)


def serve_dist(port: int, lan: bool) -> http.server.ThreadingHTTPServer:
    """A static server for dist/, in a thread of this process."""
    handler = functools.partial(QuietHandler, directory=str(DIST))
    server = ExclusiveServer(("0.0.0.0" if lan else "127.0.0.1", port), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


# ---- commands ------------------------------------------------------------------------------

def cmd_dev(args: argparse.Namespace) -> int:
    need_ports(*([DEV_PORT] if args.cloud else [RELAY_PORT, DEV_PORT]))
    local = prepare_local_packs()
    group = Group()
    if not args.cloud:
        start_relay(group, args.lan, watch=True)
    vite = [tool("npx"), "vite", "--port", str(DEV_PORT), "--strictPort"] + (["--host", "0.0.0.0"] if args.lan else [])

    def on_vite(line: str) -> bool:
        # Vite lists its own addresses (IPs only); ours follow, with the Tailscale name.
        if "ready in" in line:
            threading.Timer(0.3, print_urls, (DEV_PORT, args.lan, args.cloud)).start()
        return True

    group.start("vite", vite, env=game_env(args.cloud, local), on_line=on_vite)
    return group.wait()


def cmd_serve(args: argparse.Namespace) -> int:
    need_ports(*([args.port] if args.cloud else [RELAY_PORT, args.port]))
    local = prepare_local_packs()
    if args.watch:
        run([tool("npm"), "run", "typecheck"])  # the watch builds; the types are checked once here
    elif not args.no_build:
        run([tool("npm"), "run", "build"], env=game_env(args.cloud, local))
    if not args.watch and not (DIST / "index.html").is_file():
        raise ToolError("dist/index.html not found: run 'py build.py build' first")
    group = Group()
    if not args.cloud:
        start_relay(group, args.lan, watch=args.watch)
    server = serve_dist(args.port, args.lan)
    if args.watch:
        first = [False]
        urls = page_urls(args.port, args.lan)
        short = urls[1] if args.lan and len(urls) > 1 else urls[0]  # the network name (Tailscale) first

        def on_build(line: str) -> bool:
            if "built in" in line:
                if not first[0]:
                    first[0] = True
                    threading.Timer(0.3, print_urls, (args.port, args.lan, args.cloud)).start()
                else:
                    threading.Timer(0.3, say, (f"[build.py] rebuilt: reload the page ({short})",)).start()
            return True

        group.start("vite build --watch", [tool("npx"), "vite", "build", "--watch"], env=game_env(args.cloud, local), on_line=on_build)
    else:
        threading.Timer(1.0, print_urls, (args.port, args.lan, args.cloud)).start()
    try:
        return group.wait()
    finally:
        server.shutdown()


def cmd_relay(args: argparse.Namespace) -> int:
    need_ports(RELAY_PORT)
    group = Group()
    start_relay(group, args.lan, watch=args.watch)
    print(f"[build.py] Room server on http://{'0.0.0.0' if args.lan else '127.0.0.1'}:{RELAY_PORT} - Ctrl+C stops it.", flush=True)
    return group.wait()


def cmd_build(args: argparse.Namespace) -> int:
    run([tool("npm"), "run", "build:single" if args.single else "build"])
    return 0


TESTS: dict[str, list[tuple[list[str], pathlib.Path]]] = {
    "unit": [(["npm", "run", "test:unit"], ROOT)],
    "server": [(["npm", "test"], SERVER)],
    "e2e": [(["npm", "run", "test:e2e"], ROOT)],
    "online": [(["npm", "run", "test:e2e:online"], ROOT)],
    "cloudflare": [(["npm", "run", "test:cloudflare"], SERVER)],
}
TESTS["quick"] = TESTS["unit"] + TESTS["server"]


def cmd_test(args: argparse.Namespace) -> int:
    kinds = ["unit", "server", "e2e", "online", "cloudflare"] if args.kind == "all" else [args.kind]
    for kind in kinds:
        for cmd, cwd in TESTS[kind]:
            run([tool(cmd[0]), *cmd[1:]], cwd)
    return 0


def cmd_setup(_args: argparse.Namespace) -> int:
    run([tool("npm"), "install"], ROOT)
    run([tool("npm"), "install"], SERVER)
    return 0


def cmd_info(_args: argparse.Namespace) -> int:
    print("[build.py] Tools")
    for name in ("node", "npm", "bun", "tailscale"):
        print(f"    {name:<10} {version_of(name)}")
    print(f"    {'python':<10} {sys.version.split()[0]}")
    print("[build.py] This machine on its networks")
    print(f"    LAN        {', '.join(lan_addresses()) or '-'}")
    print(f"    Tailscale  {', '.join(tailscale_names()) or '-'}")
    token = (SERVER / ".env").is_file() and "MONITOR_TOKEN" in (SERVER / ".env").read_text(encoding="utf-8")
    print(f"[build.py] Monitor token in server/.env: {'yes' if token else 'no (the /monitor page is off)'}")
    return 0


# ---- menu ----------------------------------------------------------------------------------

MENU: list[tuple[str, list[str]]] = [
    ("Develop: game + room server, this machine only", ["dev"]),
    ("Develop on the network (home, Tailscale): other devices join", ["dev", "--lan"]),
    ("Serve the build + room server on the network", ["serve", "--lan"]),
    ("Serve the build on the network, rebuilding on save", ["serve", "--lan", "--watch"]),
    ("Serve the build on the network, rooms on Cloudflare", ["serve", "--lan", "--cloud"]),
    ("Room server only, on the network", ["relay", "--lan"]),
    ("Build dist/", ["build"]),
    ("Tests: unit + server", ["test", "quick"]),
    ("Tests: online e2e (minutes)", ["test", "online"]),
    ("Install dependencies (game and server)", ["setup"]),
    ("Info: tools and addresses", ["info"]),
]


def run_menu(input_fn: Callable[[str], str] = input, dispatch: Callable[[list[str]], int] | None = None) -> int:
    """The menu: pick a number, run it; q leaves."""
    dispatch = dispatch or main
    while True:
        print("\nOpen Oca - build.py")
        for i, (label, argv) in enumerate(MENU, 1):
            print(f"  {i:>2}. {label:<62} py build.py {' '.join(argv)}")
        print("   q. Quit")
        try:
            choice = input_fn("> ").strip().lower()
        except (EOFError, KeyboardInterrupt):
            return 0
        if choice in ("q", "quit", "exit", ""):
            return 0
        if choice.isdigit() and 1 <= int(choice) <= len(MENU):
            dispatch(MENU[int(choice) - 1][1])
        else:
            print("[build.py] Pick a number from the list, or q.")


def parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="build.py", description="Open Oca: build, serve, and run the room server.")
    sub = p.add_subparsers(dest="command")

    dev = sub.add_parser("dev", help="Vite dev server + room server")
    dev.add_argument("--lan", action="store_true", help="listen on every network (home, Tailscale)")
    dev.add_argument("--cloud", action="store_true", help="rooms on the deployed server (network.relay_url), no local one")
    dev.set_defaults(func=cmd_dev)

    serve = sub.add_parser("serve", help="build dist/, serve it, + room server")
    serve.add_argument("--lan", action="store_true", help="listen on every network (home, Tailscale)")
    serve.add_argument("--cloud", action="store_true", help="rooms on the deployed server (network.relay_url), no local one")
    serve.add_argument("--watch", action="store_true", help="rebuild on save; the room server restarts on save")
    serve.add_argument("--no-build", action="store_true", help="serve dist/ as it is")
    serve.add_argument("--port", type=int, default=SERVE_PORT)
    serve.set_defaults(func=cmd_serve)

    relay = sub.add_parser("relay", help="the room server alone")
    relay.add_argument("--lan", action="store_true", help="listen on every network (home, Tailscale)")
    relay.add_argument("--watch", action="store_true", help="restart on save")
    relay.set_defaults(func=cmd_relay)

    build = sub.add_parser("build", help="dist/ (or dist-single/ with --single)")
    build.add_argument("--single", action="store_true")
    build.set_defaults(func=cmd_build)

    test = sub.add_parser("test", help="run tests")
    test.add_argument("kind", nargs="?", default="quick", choices=[*TESTS, "all"],
                      help="quick = unit + server (default); online and e2e take minutes")
    test.set_defaults(func=cmd_test)

    sub.add_parser("setup", help="npm install for the game and server/").set_defaults(func=cmd_setup)
    sub.add_parser("info", help="tools, versions, addresses").set_defaults(func=cmd_info)
    return p


def main(argv: list[str] | None = None) -> int:
    # Tools print symbols (a check mark) a Windows code page may not have: shown as "?", not a crash.
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(errors="replace")  # type: ignore[union-attr]
    args = parser().parse_args(argv)
    if not args.command:
        return run_menu()
    try:
        return args.func(args)
    except ToolError as e:
        print(f"[build.py] {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
