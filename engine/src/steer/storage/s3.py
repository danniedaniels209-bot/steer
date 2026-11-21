"""Minimal S3 client (AWS Signature Version 4) for Cloudflare R2, using httpx. No extra dependency.

Only what STEER needs: put_object, get_object, delete_object (same call shapes as boto3, so tests can swap a fake in).
Path-style URLs: https://<account>.r2.cloudflarestorage.com/<bucket>/<key>, region "auto".
The signer is checked against AWS's published SigV4 example in tests/test_storage.py.
"""

from __future__ import annotations

import hashlib
import hmac
import io
from datetime import datetime, timezone
from urllib.parse import quote

import httpx

EMPTY_SHA256 = hashlib.sha256(b"").hexdigest()


class S3Error(Exception):
    def __init__(self, message: str, code: str = "", status: int = 0):
        super().__init__(message)
        self.code = code
        self.status = status
        self.response = {"Error": {"Code": code}}


def _hmac(key: bytes, msg: str) -> bytes:
    return hmac.new(key, msg.encode("utf-8"), hashlib.sha256).digest()


def sign_v4(method: str, host: str, path: str, headers: dict[str, str], payload_sha256: str, amz_date: str, region: str,
            access_key: str, secret_key: str, service: str = "s3", query: str = "") -> str:
    """Return the Authorization header value. headers must already contain every header to sign (lower-case names)."""
    signed = sorted(h.lower() for h in headers)
    canonical_headers = "".join(f"{h}:{' '.join(str(headers[h]).strip().split())}\n" for h in signed)
    signed_headers = ";".join(signed)
    canonical_request = "\n".join([method, path, query, canonical_headers, signed_headers, payload_sha256])
    date = amz_date[:8]
    scope = f"{date}/{region}/{service}/aws4_request"
    string_to_sign = "\n".join(["AWS4-HMAC-SHA256", amz_date, scope, hashlib.sha256(canonical_request.encode()).hexdigest()])
    k = _hmac(("AWS4" + secret_key).encode(), date)
    k = _hmac(k, region)
    k = _hmac(k, service)
    k = _hmac(k, "aws4_request")
    signature = hmac.new(k, string_to_sign.encode(), hashlib.sha256).hexdigest()
    return f"AWS4-HMAC-SHA256 Credential={access_key}/{scope}, SignedHeaders={signed_headers}, Signature={signature}"


class S3Client:
    def __init__(self, endpoint: str, access_key: str, secret_key: str, region: str = "auto",
                 http: httpx.Client | None = None) -> None:
        self.endpoint = endpoint.rstrip("/")
        url = httpx.URL(self.endpoint)
        self.host = url.host if url.port is None else f"{url.host}:{url.port}"
        # Endpoints may carry a path (Supabase Storage: https://<ref>.supabase.co/storage/v1/s3); it is part of what gets signed.
        self.base_path = url.path.rstrip("/")
        self.origin = f"{url.scheme}://{self.host}"
        self.access_key, self.secret_key, self.region = access_key, secret_key, region
        self.http = http or httpx.Client(timeout=httpx.Timeout(60.0, connect=10.0))

    def _request(self, method: str, bucket: str, key: str, body: bytes = b"", content_type: str | None = None) -> httpx.Response:
        path = self.base_path + "/" + quote(bucket, safe="") + "/" + "/".join(quote(seg, safe="-_.~") for seg in key.split("/"))
        payload_hash = hashlib.sha256(body).hexdigest() if body else EMPTY_SHA256
        amz_date = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        headers = {"host": self.host, "x-amz-content-sha256": payload_hash, "x-amz-date": amz_date}
        if content_type:
            headers["content-type"] = content_type
        headers["authorization"] = sign_v4(method, self.host, path, dict(headers), payload_hash, amz_date, self.region,
                                           self.access_key, self.secret_key)
        last: Exception | None = None
        for _ in range(3):  # retry network blips and 5xx; never retry 4xx
            try:
                r = self.http.request(method, self.origin + path, content=body or None, headers=headers)
            except httpx.HTTPError as exc:
                last = exc
                continue
            if r.status_code < 500:
                return r
            last = S3Error(f"storage server error {r.status_code}", "ServerError", r.status_code)
        raise S3Error(f"file storage unreachable: {type(last).__name__}", "Unavailable")

    def put_object(self, Bucket: str, Key: str, Body: bytes, ContentType: str) -> None:  # noqa: N803 - boto3 names
        r = self._request("PUT", Bucket, Key, Body, ContentType)
        if r.status_code >= 300:
            raise S3Error(f"upload refused ({r.status_code})", "PutFailed", r.status_code)

    def get_object(self, Bucket: str, Key: str) -> dict:  # noqa: N803
        r = self._request("GET", Bucket, Key)
        if r.status_code == 404:
            raise S3Error("not found", "NoSuchKey", 404)
        if r.status_code >= 300:
            raise S3Error(f"download refused ({r.status_code})", "GetFailed", r.status_code)
        return {"Body": io.BytesIO(r.content)}

    def delete_object(self, Bucket: str, Key: str) -> None:  # noqa: N803
        r = self._request("DELETE", Bucket, Key)
        if r.status_code >= 300 and r.status_code != 404:
            raise S3Error(f"delete refused ({r.status_code})", "DeleteFailed", r.status_code)
