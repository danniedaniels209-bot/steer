"""Publish an over-the-air STEER app update. Run this on YOUR machine (the admin's), never on the server.

The update is signed here with your private key, so even someone who took over the server could not push code to phones:
the server refuses anything not signed by you, and the app refuses anything the server didn't serve with your signature.

One-time setup
  1. In steer/mobile:   npx expo-updates codesigning:generate --key-output-directory keys --certificate-output-directory certs \
                           --certificate-validity-duration-years 10 --certificate-common-name "STEER"
     Keep keys/private-key.pem secret (never commit it). certs/certificate.pem goes in the app (app.json updates.codeSigningCertificate)
  2. On the server set STEER_UPDATES_PUBLIC_KEY_FILE to a copy of certs/certificate.pem (or keys/public-key.pem),
     and STEER_ADMIN_USER_IDS to your account ID.
  3. In app.json: updates.url = https://<server>/v1/updates/manifest, runtimeVersion set, codeSigningMetadata {keyid: "main", alg: "rsa-v1_5-sha256"}.

Every release (preferred one-command wrapper)
  cd steer/mobile && npm run publish-update -- --message "What changed" [--rollout 0|10|100]
  The wrapper runs expo export and this script. Set STEER_ADMIN_TOKEN and STEER_UPDATES_PRIVATE_KEY_FILE first.

The wrapper also stages a signed rollback directive. Activate it from phone/web Admin mode to roll everyone back.
Pause a bad release: PATCH /v1/admin/updates/releases/<id> {"status": "paused"}; widen a staged one:
{"status": "active", "rollout_percent": 100}.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import mimetypes
import os
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path

import httpx
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding


def b64url_sha256(data: bytes) -> str:
    return base64.urlsafe_b64encode(hashlib.sha256(data).digest()).rstrip(b"=").decode()


def sign(private_key_path: Path, body: str) -> str:
    key = serialization.load_pem_private_key(private_key_path.read_bytes(), password=None)
    return base64.b64encode(key.sign(body.encode("utf-8"), padding.PKCS1v15(), hashes.SHA256())).decode()


def build_manifest(dist: Path, platform: str, runtime: str, server: str, upload) -> tuple[str, list[Path]]:
    meta = json.loads((dist / "metadata.json").read_text(encoding="utf-8"))
    fm = meta["fileMetadata"][platform]
    base = f"{server.rstrip('/')}/v1/updates/assets/"

    def asset(rel: str, ext: str | None, launch: bool = False) -> dict:
        path = dist / rel
        data = path.read_bytes()
        h = b64url_sha256(data)
        ctype = "application/javascript" if launch else (mimetypes.guess_type(f"x.{ext}")[0] if ext else None) or "application/octet-stream"
        upload(path, ctype)
        out = {"hash": h, "key": hashlib.md5(data).hexdigest(), "contentType": ctype, "url": base + h}  # noqa: S324 - Expo uses md5 keys
        if not launch and ext:
            out["fileExtension"] = f".{ext}"
        return out

    manifest = {
        "id": str(uuid.uuid4()),
        "createdAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "runtimeVersion": runtime,
        "launchAsset": asset(fm["bundle"], None, launch=True),
        "assets": [asset(a["path"], a.get("ext")) for a in fm.get("assets", [])],
        "metadata": {},
        "extra": {},
    }
    return json.dumps(manifest, separators=(",", ":")), []


def rollback_body() -> str:
    return json.dumps({"type": "rollBackToEmbedded", "parameters": {
        "commitTime": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")}}, separators=(",", ":"))


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--server", default=os.environ.get("STEER_UPDATES_SERVER", "https://steer-engine.onrender.com"))
    ap.add_argument("--token", default=os.environ.get("STEER_ADMIN_TOKEN"), help="admin access token; prefer STEER_ADMIN_TOKEN")
    ap.add_argument("--platform", required=True, choices=["android", "ios"])
    ap.add_argument("--runtime-version", required=True)
    ap.add_argument("--key", type=Path, default=os.environ.get("STEER_UPDATES_PRIVATE_KEY_FILE"),
                    help="private-key.pem outside the repo; prefer STEER_UPDATES_PRIVATE_KEY_FILE")
    ap.add_argument("--dist", type=Path, help="folder made by npx expo export")
    ap.add_argument("--channel", default="production")
    ap.add_argument("--rollout", type=int, default=None, help="0 stages without delivering; default 0 for updates, 100 for explicit rollback")
    ap.add_argument("--message", default="")
    ap.add_argument("--rollback", action="store_true", help="send everyone back to the update built into the app")
    a = ap.parse_args()

    if not a.token or not a.key or not Path(a.key).is_file():
        print("Set STEER_ADMIN_TOKEN and STEER_UPDATES_PRIVATE_KEY_FILE (or pass --token and --key).", file=sys.stderr)
        return 2
    a.key = Path(a.key)
    rollout = a.rollout if a.rollout is not None else (100 if a.rollback else 0)
    if not 0 <= rollout <= 100:
        print("--rollout must be between 0 and 100.", file=sys.stderr)
        return 2

    headers = {"Authorization": f"Bearer {a.token}"}
    with httpx.Client(base_url=a.server.rstrip("/"), headers=headers, timeout=120) as client:
        def upload(path: Path, ctype: str) -> None:
            with path.open("rb") as fh:
                r = client.post("/v1/admin/updates/assets", files={"file": (path.name, fh, ctype)}, data={"content_type": ctype})
            r.raise_for_status()

        if a.rollback:
            body = rollback_body()
            kind, rid = "rollback", str(uuid.uuid4())
        else:
            if not a.dist or not (a.dist / "metadata.json").is_file():
                print("--dist must be the folder made by `npx expo export` (it contains metadata.json)", file=sys.stderr)
                return 2
            body, _ = build_manifest(a.dist, a.platform, a.runtime_version, a.server, upload)
            kind, rid = "update", json.loads(body)["id"]
        payload = {"platform": a.platform, "runtime_version": a.runtime_version, "channel": a.channel, "kind": kind, "id": rid,
                   "body": body, "signature": sign(a.key, body), "key_id": "main", "rollout_percent": rollout, "message": a.message}
        r = client.post("/v1/admin/updates/releases", json=payload)
        if r.status_code >= 400:
            print(f"Refused ({r.status_code}): {r.text}", file=sys.stderr)
            return 1
        print(f"Published {kind} {rid} for {a.platform} {a.runtime_version} on {a.channel} to {rollout}% of phones.")
        if not a.rollback:
            rb_body = rollback_body()
            rb_payload = {"platform": a.platform, "runtime_version": a.runtime_version, "channel": a.channel,
                          "kind": "rollback", "id": str(uuid.uuid4()), "body": rb_body,
                          "signature": sign(a.key, rb_body), "key_id": "main", "rollout_percent": 0,
                          "message": f"Return {a.platform} {a.runtime_version} to its built-in version"}
            rb = client.post("/v1/admin/updates/releases", json=rb_payload)
            if rb.status_code >= 400:
                print(f"Update uploaded, but the signed rollback directive was refused ({rb.status_code}): {rb.text}", file=sys.stderr)
                return 1
            print(f"Staged signed rollback {rb_payload['id']} for later phone/web admin control.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
