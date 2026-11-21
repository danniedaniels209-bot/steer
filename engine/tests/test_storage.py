"""File storage: local and R2 backends behind one interface, legacy disk paths still readable."""

import io

import pytest

from steer import storage


class FakeS3:
    def __init__(self):
        self.objects = {}

    def put_object(self, Bucket, Key, Body, ContentType):
        self.objects[(Bucket, Key)] = (Body, ContentType)

    def get_object(self, Bucket, Key):
        if (Bucket, Key) not in self.objects:
            err = Exception("missing")
            err.response = {"Error": {"Code": "NoSuchKey"}}
            raise err
        return {"Body": io.BytesIO(self.objects[(Bucket, Key)][0])}

    def delete_object(self, Bucket, Key):
        self.objects.pop((Bucket, Key), None)


def test_safe_key_cannot_escape():
    assert storage.safe_key("files", "u1", "abc_My Report.pdf") == "files/u1/abc_My_Report.pdf"
    assert storage.safe_key("files", "../../etc", "passwd") == "files/etc/passwd"
    with pytest.raises(storage.StorageError):
        storage.safe_key("", "..")


@pytest.mark.asyncio
async def test_local_round_trip_and_legacy_paths(tmp_path):
    ref = await storage.put("files/u1/a.pdf", b"%PDF-1", "application/pdf")
    assert ref == "store://files/u1/a.pdf" and await storage.read(ref) == b"%PDF-1"
    await storage.delete(ref)
    assert await storage.read(ref) is None
    legacy = tmp_path / "old.txt"
    legacy.write_bytes(b"from before")
    assert await storage.read(str(legacy)) == b"from before"
    with pytest.raises(storage.StorageError):
        await storage.put("../escape.txt", b"x")


@pytest.mark.asyncio
async def test_r2_backend_uses_the_bucket():
    s3 = FakeS3()
    storage.set_backend(storage.R2Backend("acct", "key", "secret", "steer-files", client=s3))
    ref = await storage.put("updates/assets/h1", b"bundle", "application/javascript")
    assert s3.objects[("steer-files", "updates/assets/h1")] == (b"bundle", "application/javascript")
    assert await storage.read(ref) == b"bundle"
    assert await storage.read("store://missing") is None
    await storage.delete(ref)
    assert ("steer-files", "updates/assets/h1") not in s3.objects


def test_r2_needs_all_settings():
    with pytest.raises(storage.StorageError):
        storage.R2Backend("acct", "", "secret", "bucket", client=FakeS3())


@pytest.mark.asyncio
async def test_generated_files_go_through_storage(client):
    s3 = FakeS3()
    storage.set_backend(storage.R2Backend("acct", "key", "secret", "steer-files", client=s3))
    r = await client.post("/v1/files/document", json={"format": "pdf", "title": "Notes", "markdown": "# Hi"})
    assert r.status_code == 201, r.text
    assert any(k.startswith("files/") for _, k in s3.objects)  # nothing on local disk
    dl = await client.get(r.json()["download"])
    assert dl.status_code == 200 and dl.content[:5] == b"%PDF-" and "attachment" in dl.headers["content-disposition"]


def test_sigv4_matches_the_aws_published_example():
    """AWS S3 SigV4 docs, 'GET Object' example: known keys, date and expected signature."""
    from steer.storage.s3 import EMPTY_SHA256, sign_v4

    headers = {"host": "examplebucket.s3.amazonaws.com", "range": "bytes=0-9", "x-amz-content-sha256": EMPTY_SHA256,
               "x-amz-date": "20130524T000000Z"}
    auth = sign_v4("GET", "examplebucket.s3.amazonaws.com", "/test.txt", headers, EMPTY_SHA256, "20130524T000000Z", "us-east-1",
                   "AKIAIOSFODNN7EXAMPLE", "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY")
    assert auth.endswith("Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41")
    assert "SignedHeaders=host;range;x-amz-content-sha256;x-amz-date" in auth


def test_s3_client_talks_to_r2_paths():
    import httpx

    from steer.storage.s3 import S3Client, S3Error

    seen = []

    def handler(request):
        seen.append((request.method, request.url.raw_path.decode(), request.headers.get("authorization", "")))
        if request.method == "GET" and request.url.path.endswith("missing"):
            return httpx.Response(404)
        if request.method == "GET":
            return httpx.Response(200, content=b"hello")
        return httpx.Response(200)

    c = S3Client("https://acct.r2.cloudflarestorage.com", "AK", "SK", http=httpx.Client(transport=httpx.MockTransport(handler)))
    c.put_object(Bucket="steer-files", Key="files/u1/a b.pdf", Body=b"x", ContentType="application/pdf")
    assert c.get_object(Bucket="steer-files", Key="files/u1/a b.pdf")["Body"].read() == b"hello"
    try:
        c.get_object(Bucket="steer-files", Key="missing")
        raise AssertionError("expected NoSuchKey")
    except S3Error as exc:
        assert exc.response["Error"]["Code"] == "NoSuchKey"
    assert seen[0][1] == "/steer-files/files/u1/a%20b.pdf" and seen[0][2].startswith("AWS4-HMAC-SHA256 Credential=AK/")


def test_s3_client_keeps_an_endpoint_path_in_the_url_and_the_signature():
    """Supabase Storage lives under /storage/v1/s3; that prefix must be requested AND signed, or every call is refused."""
    import httpx

    from steer.storage.s3 import S3Client

    seen = []

    def handler(req: httpx.Request) -> httpx.Response:
        seen.append(req)
        return httpx.Response(200, content=b"ok")

    c = S3Client("https://abc.supabase.co/storage/v1/s3", "AK", "SK", region="eu-west-2",
                 http=httpx.Client(transport=httpx.MockTransport(handler)))
    c.put_object(Bucket="steer", Key="u/1/a b.txt", Body=b"hi", ContentType="text/plain")
    req = seen[0]
    assert str(req.url) == "https://abc.supabase.co/storage/v1/s3/steer/u/1/a%20b.txt"
    assert req.headers["host"] == "abc.supabase.co"
    assert "/eu-west-2/s3/aws4_request" in req.headers["authorization"]
    # the signature must cover the full path, so recompute it with the prefixed path and compare
    from steer.storage.s3 import sign_v4

    h = {k: req.headers[k] for k in ("host", "x-amz-content-sha256", "x-amz-date", "content-type")}
    expected = sign_v4("PUT", "abc.supabase.co", "/storage/v1/s3/steer/u/1/a%20b.txt", h, req.headers["x-amz-content-sha256"],
                       req.headers["x-amz-date"], "eu-west-2", "AK", "SK")
    assert req.headers["authorization"] == expected


def test_s3_backend_needs_https_and_all_settings(monkeypatch):
    from steer.storage import S3Backend, StorageError

    with pytest.raises(StorageError):
        S3Backend("", "us-east-1", "AK", "SK", "b")
    with pytest.raises(StorageError):
        S3Backend("http://insecure.example/storage/v1/s3", "us-east-1", "AK", "SK", "b")
    b = S3Backend("https://abc.supabase.co/storage/v1/s3", "", "AK", "SK", "steer", client=object())
    assert b.bucket == "steer" and b.name == "s3"


@pytest.mark.asyncio
async def test_storage_startup_self_check_and_health_config_booleans_only(app, client, monkeypatch):
    # 1. Default test setup: sqlite, local storage, no telegram token, no updates key, no admins
    r0 = await client.get("/v1/health")
    assert r0.status_code == 200
    cfg0 = r0.json()["config"]
    assert cfg0["database"] == "sqlite"
    assert cfg0["storage"] == "local"
    assert cfg0["storage_status"] == "ok"
    assert cfg0["storage_ok"] is True
    assert cfg0["telegram"] == "off"
    assert cfg0["updates_signing_key"] == "missing"
    assert cfg0["admins_configured"] is False

    # 2. Boot self-check with S3 backend does put/get/delete under healthcheck/ and leaves bucket clean
    class SpyS3(FakeS3):
        def __init__(self):
            super().__init__()
            self.ops = []

        def put_object(self, Bucket, Key, Body, ContentType):
            self.ops.append(("put", Bucket, Key, Body))
            super().put_object(Bucket, Key, Body, ContentType)

        def get_object(self, Bucket, Key):
            self.ops.append(("get", Bucket, Key))
            return super().get_object(Bucket, Key)

        def delete_object(self, Bucket, Key):
            self.ops.append(("delete", Bucket, Key))
            super().delete_object(Bucket, Key)

    spy = SpyS3()
    storage.set_backend(storage.S3Backend("https://abc.supabase.co/storage/v1/s3", "eu-west-1", "AK-SECRET", "SK-SECRET", "steer", client=spy))
    status = await storage.self_check()
    assert status == "ok"
    assert [op[0] for op in spy.ops] == ["put", "get", "delete"]
    assert all(op[2].startswith("healthcheck/") for op in spy.ops)
    assert spy.objects == {}

    # Configure postgres URL, telegram token, updates public key, and admin IDs -> check booleans/enums only, never values
    monkeypatch.setattr(app.settings, "database_url", "postgresql+asyncpg://u:topsecret@db.example.com:5432/steer")
    monkeypatch.setattr(app.settings, "telegram_bot_token", "999888:secret-bot-tok")
    monkeypatch.setattr(app.settings, "updates_public_key", "-----BEGIN PUBLIC KEY-----\nFAKEKEY\n-----END PUBLIC KEY-----")
    monkeypatch.setattr(app.settings, "admin_user_ids", "admin-user-1,admin-user-2")

    r1 = await client.get("/v1/health")
    assert r1.status_code == 200
    body_text = r1.text
    cfg1 = r1.json()["config"]
    assert cfg1["database"] == "postgres"
    assert cfg1["storage"] == "s3"
    assert cfg1["storage_status"] == "ok"
    assert cfg1["storage_ok"] is True
    assert cfg1["telegram"] == "on"
    assert cfg1["updates_signing_key"] == "set"
    assert cfg1["admins_configured"] is True
    for secret in ("topsecret", "999888:secret-bot-tok", "FAKEKEY", "admin-user-1", "AK-SECRET", "SK-SECRET"):
        assert secret not in body_text

    # 3. Failing S3 self-check does not crash the app and reports storage failed in config
    class BrokenS3:
        def put_object(self, **kwargs):
            raise RuntimeError("S3 bucket unreachable")

        def get_object(self, **kwargs):
            raise RuntimeError("S3 bucket unreachable")

        def delete_object(self, **kwargs):
            raise RuntimeError("S3 bucket unreachable")

    storage.set_backend(storage.R2Backend("acct", "AK", "SK", "steer", client=BrokenS3()))
    failed_status = await storage.self_check()
    assert failed_status == "failed"

    r2 = await client.get("/v1/health")
    assert r2.status_code == 200
    cfg2 = r2.json()["config"]
    assert cfg2["storage"] == "r2"
    assert cfg2["storage_status"] == "failed"
    assert cfg2["storage_ok"] is False
