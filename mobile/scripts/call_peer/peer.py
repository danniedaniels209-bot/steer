"""STEER internet-call test peer: a headless Chromium "second phone" on this PC.

It runs the app's own src/calls/internet.ts signalling in Chromium (fake microphone/camera) against a STEER engine.

  python scripts/call_peer/peer.py --answer [--target @handle]   wait for calls and auto-accept
  python scripts/call_peer/peer.py --call @handle [--video]      place a call
  python scripts/call_peer/peer.py --selftest [--video]          two PC peers call each other; prints PASS/FAIL

Test accounts live in .local/call-peer-account.json (never printed). Handles are printed; they are public IDs.
"""
import argparse
import json
import os
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
MOBILE = HERE.parent.parent
ACCOUNTS = MOBILE / ".local" / "call-peer-account.json"
CHROMIUM_ARGS = ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
                 "--autoplay-policy=no-user-gesture-required"]


class ApiError(Exception):
    def __init__(self, status, detail):
        super().__init__(f"{status}: {detail}")
        self.status, self.detail = status, detail


def http(server, method, path, body=None, token=None):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(server + path, data=data, method=method)
    req.add_header("Accept", "application/json")
    if data is not None:
        req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    try:
        with urllib.request.urlopen(req, timeout=20) as res:
            raw = res.read()
            return json.loads(raw) if raw else None
    except urllib.error.HTTPError as exc:
        try:
            detail = json.loads(exc.read()).get("detail")
        except Exception:
            detail = exc.reason
        raise ApiError(exc.code, detail) from None


class Account:
    """One signed-in test account. Refreshes its access token before the 15 minute expiry."""

    def __init__(self, server, name, store):
        self.server, self.name, self.store = server, name, store
        self.user_id = self.handle = self.access = self.refresh_token = None
        self.issued = 0.0

    def _save_tokens(self, data):
        self.access, self.refresh_token, self.issued = data["access_token"], data["refresh_token"], time.time()

    def sign_in(self):
        creds = self.store.setdefault("accounts", {}).get(self.name)
        if creds is None:
            creds = {"email": f"call-peer-{secrets.token_hex(5)}@steer-test.example",
                     "password": secrets.token_urlsafe(24)}
            self.store["accounts"][self.name] = creds
            save_store(self.store)
        try:
            data = http(self.server, "POST", "/v1/auth/login", {"email": creds["email"], "password": creds["password"]})
        except ApiError as exc:
            if exc.status != 401:
                raise
            data = http(self.server, "POST", "/v1/auth/register", {"email": creds["email"], "password": creds["password"],
                                                                     "display_name": "STEER call peer"})
        self._save_tokens(data)
        self.user_id = data["user"]["id"]
        self.ensure_handle(creds)
        return self

    def token(self, fresh=False):
        if fresh or time.time() - self.issued > 600:
            try:
                self._save_tokens(http(self.server, "POST", "/v1/auth/refresh", {"refresh_token": self.refresh_token}))
            except ApiError:
                self.sign_in()
        return self.access

    def api(self, method, path, body=None):
        try:
            return http(self.server, method, path, body, self.token())
        except ApiError as exc:
            if exc.status != 401:
                raise
            return http(self.server, method, path, body, self.token(fresh=True))

    def ensure_handle(self, creds):
        try:
            me = self.api("GET", "/v1/people/me")
            if me and me.get("handle"):
                self.handle = me["handle"]
                return
        except ApiError as exc:
            if exc.status not in (404, 409, 422):  # 409: no handle claimed yet
                raise
        for _ in range(5):
            wanted = creds.get("handle") or f"callpeer_{secrets.token_hex(3)}"
            try:
                me = self.api("PUT", "/v1/people/me", {"handle": wanted, "display_name": "STEER call peer",
                                                        "discoverability": "everyone"})
                self.handle = me["handle"]
                creds["handle"] = self.handle
                save_store(self.store)
                return
            except ApiError as exc:
                if exc.status != 409:
                    raise
                creds.pop("handle", None)
        raise SystemExit("Could not claim a STEER handle for the test peer")


def load_store():
    try:
        return json.loads(ACCOUNTS.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {"accounts": {}}


def save_store(store):
    ACCOUNTS.parent.mkdir(parents=True, exist_ok=True)
    ACCOUNTS.write_text(json.dumps(store, indent=2), encoding="utf-8")


def clean(handle):
    return handle.strip().lstrip("@").lower()


def ensure_connection(me, target, wait_s=300, other=None):
    """Return the target's user id once connected. Accepts their request, or sends one and waits."""
    target = clean(target)
    sent = False
    deadline = time.time() + wait_s
    while True:
        for row in me.api("GET", "/v1/people/connections?status=accepted"):
            if row["handle"] == target:
                return row["user_id"]
        pending = me.api("GET", "/v1/people/connections?status=pending")
        mine = next((r for r in pending if r["handle"] == target), None)
        if mine and mine["direction"] == "incoming":
            me.api("POST", f"/v1/people/connections/{mine['id']}/accept")
            print(f"[peer] accepted @{target}'s connection request")
            continue
        if mine is None and not sent:
            me.api("POST", "/v1/people/connections", {"handle": target})
            print(f"[peer] sent a connection request to @{target}")
        sent = True
        if time.time() > deadline:
            raise SystemExit(f"@{target} has not accepted the connection request from @{me.handle}")
        if other is not None:  # self-test: the other side is ours too
            for row in other.api("GET", "/v1/people/connections?status=pending"):
                if row["handle"] == me.handle and row["direction"] == "incoming":
                    other.api("POST", f"/v1/people/connections/{row['id']}/accept")
            time.sleep(0.5)
            continue
        print(f"[peer] waiting for @{target} to accept the connection request from @{me.handle} ...")
        time.sleep(5)


def place_call(me, target_handle, target_id, media):
    room = me.api("POST", "/v1/people/conversations", {"kind": "direct", "handle": clean(target_handle)})
    for _ in range(2):
        try:
            return me.api("POST", f"/v1/people/conversations/{room['id']}/calls",
                          {"media": media, "participant_ids": [target_id]})
        except ApiError as exc:
            if exc.status != 409:
                raise
            # A call left over from an earlier run: hang it up first.
            for old in me.api("GET", f"/v1/people/conversations/{room['id']}/calls?limit=5")["calls"]:
                if old["status"] in ("ringing", "active"):
                    action = "cancel" if old["status"] == "ringing" and old["user_id"] == me.user_id else "end"
                    try:
                        me.api("POST", f"/v1/people/calls/{old['id']}/{action}")
                    except ApiError:
                        pass
    raise SystemExit("A call is already in progress in this conversation")


def build_web():
    """Transpile the app's call module for Chromium, next to peer.html, in a temp folder."""
    out = Path(tempfile.mkdtemp(prefix="steer-call-peer-"))
    shutil.copy(HERE / "peer.html", out / "peer.html")
    script = ("const ts=require('typescript');const fs=require('fs');"
              "const src=fs.readFileSync(process.argv[1],'utf8');"
              "const r=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext}});"
              "fs.writeFileSync(process.argv[2],r.outputText);")
    subprocess.run(["node", "-e", script, str(MOBILE / "src" / "calls" / "internet.ts"), str(out / "internet.js")],
                   cwd=MOBILE, check=True)
    return out


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve(folder):
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(folder)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, f"http://127.0.0.1:{httpd.server_address[1]}/peer.html"


def open_peer(browser, url, account, label):
    context = browser.new_context()
    page = context.new_page()
    page.expose_function("peerConfig", lambda: {"baseUrl": account.server, "self": account.user_id})
    page.expose_function("peerToken", lambda fresh=False: account.token(bool(fresh)))
    page.expose_function("peerLog", lambda msg: print(f"[{label}] {msg}", flush=True))

    def request(path, method="GET"):
        if not path.startswith("/v1/people/") or method not in ("GET", "POST"):
            return {"error": "path not allowed"}
        try:
            return {"data": account.api(method, path)}
        except ApiError as exc:
            return {"error": str(exc.detail), "status": exc.status}

    page.expose_function("peerRequest", request)
    page.on("console", lambda m: print(f"[{label}] console {m.type}: {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: print(f"[{label}] page error: {e}"))
    page.goto(url)
    page.wait_for_function("window.peerReady === true", timeout=15000)
    return page


def stats(page):
    return page.evaluate("window.peerStats()")


def report(label, s, prev):
    delta = max(0, s["audioIn"] - (prev["audioIn"] if prev else 0))
    video = f" videoIn={s['videoIn']} frames={s['videoFrames']}" if s["videoIn"] else ""
    print(f"[{label}] media={s['media']} pc={s['pc']} audioIn={s['audioIn']} (+{delta}) audioOut={s['audioOut']} "
          f"energy={s['audioEnergy']:.4f}{video}{' error=' + s['error'] if s['error'] else ''}", flush=True)
    return delta


def launch(p, headed=False):
    return p.chromium.launch(headless=not headed, args=CHROMIUM_ARGS)


def run_single(args):
    from playwright.sync_api import sync_playwright
    store = load_store()
    me = Account(args.server, args.account, store).sign_in()
    print(f"[peer] signed in as @{me.handle} on {args.server}")
    target_id = ensure_connection(me, args.target or args.call, args.connect_wait) if (args.target or args.call) else None
    web = build_web()
    httpd, url = serve(web)
    try:
        with sync_playwright() as p:
            browser = launch(p, args.headed)
            page = open_peer(browser, url, me, "peer")
            if args.call:
                call = place_call(me, args.call, target_id, "video" if args.video else "audio")
                print(f"[peer] calling @{clean(args.call)} (call {call['id']}); answer it on the phone within 45 s")
                page.evaluate("info => window.peerPlace(info)", call)
            else:
                page.evaluate("once => window.peerAnswerLoop(once)", args.once)
                print(f"[peer] call @{me.handle} from the phone; this peer answers automatically (Ctrl+C to stop)")
            prev, flowing, connected_at, seen, hung = None, False, None, False, False
            while True:
                page.wait_for_timeout(2000)
                s = stats(page)
                if s["media"] == "none":
                    continue
                seen = True
                delta = report("peer", s, prev)
                if s["media"] == "connected" and delta > 0 and s["audioEnergy"] > 0 and not flowing:
                    flowing = True
                    print("[peer] REMOTE AUDIO FLOWING (bytes received increasing)", flush=True)
                if s["media"] == "connected" and connected_at is None:
                    connected_at = time.time()
                if args.seconds and connected_at and not hung and time.time() - connected_at > args.seconds:
                    hung = True
                    print(f"[peer] hanging up after {args.seconds} s")
                    page.evaluate("window.peerEnd()")
                prev = s
                if seen and s["media"] == "ended":
                    print(f"[peer] call ended; remote audio {'was' if flowing else 'was NOT'} received; "
                          f"tracks stopped={s['tracksStopped']}")
                    if args.call or args.once:
                        break
                    prev, flowing, connected_at, seen, hung = None, False, None, False, False
            browser.close()
    finally:
        httpd.shutdown()
        shutil.rmtree(web, ignore_errors=True)


def run_selftest(args):
    from playwright.sync_api import sync_playwright
    store = load_store()
    a = Account(args.server, "peer", store).sign_in()
    b = Account(args.server, "peer2", store).sign_in()
    print(f"[selftest] caller @{a.handle}, callee @{b.handle} on {args.server}")
    b_id = ensure_connection(a, b.handle, 60, other=b)
    web = build_web()
    httpd, url = serve(web)
    ok, why = False, "timed out before audio flowed both ways"
    try:
        with sync_playwright() as p:
            browser = launch(p, args.headed)
            pa = open_peer(browser, url, a, "A")
            pb = open_peer(browser, url, b, "B")
            pb.evaluate("once => window.peerAnswerLoop(once)", True)
            pa.wait_for_timeout(1000)
            call = place_call(a, b.handle, b_id, "video" if args.video else "audio")
            print(f"[selftest] A calls B ({call['media']})")
            pa.evaluate("info => window.peerPlace(info)", call)
            prev = {"A": None, "B": None}
            good = {"A": 0, "B": 0}
            deadline = time.time() + 40
            while time.time() < deadline:
                pa.wait_for_timeout(1000)
                for label, page in (("A", pa), ("B", pb)):
                    s = stats(page)
                    delta = report(label, s, prev[label])
                    video_ok = not args.video or s["videoFrames"] > 0
                    good[label] = good[label] + 1 if (s["pc"] == "connected" and delta > 500 and s["audioEnergy"] > 0
                                                      and video_ok and prev[label] is not None) else 0
                    prev[label] = s
                if good["A"] >= 3 and good["B"] >= 3:
                    ok = True
                    break
            if ok:
                print("[selftest] audio flowing both ways for 3 consecutive seconds; A hangs up")
                pa.evaluate("window.peerEnd()")
                ended = False
                for _ in range(10):
                    pa.wait_for_timeout(1000)
                    sa, sb = stats(pa), stats(pb)
                    if sa["media"] == "ended" and sb["media"] == "ended" and sa["tracksStopped"] and sb["tracksStopped"]:
                        ended = True
                        break
                if not ended:
                    ok, why = False, f"hang-up did not release both sides (A={sa['media']}, B={sb['media']})"
                else:
                    print("[selftest] both sides ended and stopped their microphone tracks")
            browser.close()
    finally:
        httpd.shutdown()
        shutil.rmtree(web, ignore_errors=True)
    print("PASS" if ok else f"FAIL: {why}")
    return 0 if ok else 1


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--answer", action="store_true", help="wait for incoming calls and accept them")
    mode.add_argument("--call", metavar="@HANDLE", help="call this STEER handle")
    mode.add_argument("--selftest", action="store_true", help="two PC peers call each other; PASS/FAIL")
    parser.add_argument("--target", metavar="@HANDLE", help="with --answer: make sure this handle is connected first")
    parser.add_argument("--server", default=os.environ.get("STEER_SERVER", "http://127.0.0.1:8000"))
    parser.add_argument("--account", default="peer", help="name of the saved test account (default: peer)")
    parser.add_argument("--video", action="store_true", help="video call (fake camera)")
    parser.add_argument("--seconds", type=int, default=0, help="hang up this many seconds after media connects")
    parser.add_argument("--once", action="store_true", help="with --answer: exit after the first call")
    parser.add_argument("--connect-wait", type=int, default=300, help="seconds to wait for a connection request")
    parser.add_argument("--headed", action="store_true", help="show the browser window")
    args = parser.parse_args()
    args.server = args.server.rstrip("/")
    if args.selftest:
        sys.exit(run_selftest(args))
    try:
        run_single(args)
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
