import hashlib
import json

from sqlalchemy import select

from steer.db import utcnow
from steer.documents.models import DocumentRecord
from tests.test_nearby import encoded, enroll
from tests.test_people_identity import actor, auth_env, people


async def bundle(client, files=None, message_id='c' * 32, kind='file', enrolled=None):
    if enrolled is None:
        left, registered = await enroll(client, 1)
        right, _ = await enroll(client, 2)
    else:
        left, registered, right = enrolled
    files = files or []
    manifest = {"v": 1, "title": "Selected offline items", "items": [{"kind": kind, "title": "Imported copy", "data": {"example": True},
        "files": [f["id"] for f in files]}], "files": files}
    body = json.dumps({"v": 1, "realm": registered["authority"]["realm"], "id": message_id, "from_user": "u1", "to_user": "u2",
        "from_device": '1' * 32, "to_device": '2' * 32, "created_at": utcnow().isoformat(), "kind": "share", "payload": {"manifest": manifest}}, separators=(",", ":"))
    return {"body": body, "signature": encoded(left.sign(body.encode())), "receipt": encoded(right.sign(b"steer-nearby-receipt-v1\n" + body.encode()))}


def descriptor(data):
    return {"id": 'f' * 32, "name": "note.txt", "mime": "text/plain", "size": len(data), "sha256": hashlib.sha256(data).hexdigest(), "chunk_size": 2048}


async def test_generic_snapshot_is_receiver_owned_idempotent_and_isolated(people):
    _, client = people
    body = await bundle(client, kind="invoice")
    assert (await client.post('/v1/share/import', json=body)).status_code == 403
    response = await client.post('/v1/share/import', headers=actor(2), json=body)
    assert response.status_code == 200, response.text
    row = response.json()
    assert row["owner_id"] == 'u2' and row["status"] == 'ready'
    assert row["manifest"]["items"][0]["kind"] == 'invoice'
    repeated = await client.post('/v1/share/import', headers=actor(2), json=body)
    assert repeated.json()["id"] == row["id"]
    assert len((await client.get('/v1/share/copies', headers=actor(2))).json()) == 1
    assert (await client.get('/v1/share/import/' + row["id"], headers=actor(3))).status_code == 404


async def test_resumable_chunks_checksum_and_raw_owned_document_import(people):
    app, client = people
    data = b'hello offline world' * 180
    info = descriptor(data)
    body = await bundle(client, [info])
    row = (await client.post('/v1/share/import', headers=actor(2), json=body)).json()
    path = '/v1/share/import/' + row["id"]
    assert row["missing"][info["id"]] == [0, 1]
    chunkpath = path + '/files/' + info["id"] + '/chunks/'
    first = {"data": encoded(data[:2048])}
    assert (await client.put(chunkpath + '0', headers=actor(2), json=first)).status_code == 200
    repeated = await client.put(chunkpath + '0', headers=actor(2), json=first)
    assert repeated.json()["duplicate"]
    assert (await client.put(chunkpath + '0', headers=actor(2), json={"data": encoded(b'x' * 2048)})).status_code == 409
    assert (await client.post(path + '/finish', headers=actor(2))).status_code == 409
    assert (await client.get(path, headers=actor(2))).json()["missing"][info["id"]] == [1]
    assert (await client.put(chunkpath + '1', headers=actor(2), json={"data": encoded(data[2048:])})).status_code == 200
    done = await client.post(path + '/finish', headers=actor(2))
    assert done.status_code == 200, done.text
    assert done.json()["status"] == 'ready'
    doc_id = done.json()["documents"][info["id"]]
    assert (await client.post(path + '/finish', headers=actor(2))).json()["documents"][info["id"]] == doc_id
    from steer import storage
    async with app.db.session_factory() as s:
        rows = (await s.scalars(select(DocumentRecord).where(DocumentRecord.id == doc_id))).all()
        assert len(rows) == 1 and rows[0].user_id == 'u2'
        assert await storage.read(rows[0].storage_path) == data
        assert rows[0].chunk_count == 0  # Raw copy; no unrequested parser/OCR/AI execution.


async def test_bad_checksum_unpaired_actor_and_bad_manifest_never_finish(people):
    _, client = people
    data = b'original'
    info = descriptor(data)
    body = await bundle(client, [info])
    row = (await client.post('/v1/share/import', headers=actor(2), json=body)).json()
    path = '/v1/share/import/' + row["id"]
    assert (await client.put(path + '/files/' + info["id"] + '/chunks/0', headers=actor(3), json={"data": encoded(data)})).status_code == 404
    await client.put(path + '/files/' + info["id"] + '/chunks/0', headers=actor(2), json={"data": encoded(b'corrupt!')})
    assert (await client.post(path + '/finish', headers=actor(2))).status_code == 422
    bad = await bundle(client, [{**info, "name": '../private.txt'}], message_id='d' * 32)
    assert (await client.post('/v1/share/import', headers=actor(2), json=bad)).status_code == 422


async def test_every_shareable_kind_is_a_snapshot_without_triggering_actions(people):
    _, client = people
    from steer.people.share_import import Kind
    from typing import get_args
    left, registered = await enroll(client, 1)
    right, _ = await enroll(client, 2)
    for index, kind in enumerate(get_args(Kind)):
        body = await bundle(client, kind=kind, message_id=f'{index + 1:032x}', enrolled=(left, registered, right))
        response = await client.post('/v1/share/import', headers=actor(2), json=body)
        assert response.status_code == 200, (kind, response.text)


async def test_share_import_blocks_active_files_malformed_classroom_and_sanitizes_download_mime(people, tmp_path):
    app, client = people
    left, registered = await enroll(client, 1)
    right, _ = await enroll(client, 2)
    data = b"<script>alert(1)</script>"
    base = descriptor(data)
    for idx, bad_file in enumerate([
        {**base, "name": "evil.html", "mime": "text/html"},
        {**base, "name": "icon.svg", "mime": "image/svg+xml"},
        {**base, "name": "app.apk", "mime": "application/vnd.android.package-archive"},
        {**base, "name": "dropper.exe", "mime": "application/octet-stream"},
    ]):
        body = await bundle(client, [bad_file], message_id=f'e{idx:031x}', enrolled=(left, registered, right))
        resp = await client.post('/v1/share/import', headers=actor(2), json=body)
        assert resp.status_code == 422, (bad_file, resp.status_code, resp.text)

    # Whitespace-only classroom title that passes Manifest min_length=1 but fails import_transport_bundle returns 422, never 500.
    manifest = {"v": 1, "title": "Bad quiz", "items": [{"kind": "quiz", "title": "   ", "data": {}, "files": []}], "files": []}
    raw = json.dumps({"v": 1, "realm": registered["authority"]["realm"], "id": "b" * 32, "from_user": "u1", "to_user": "u2",
        "from_device": "1" * 32, "to_device": "2" * 32, "created_at": utcnow().isoformat(), "kind": "share",
        "payload": {"manifest": manifest}}, separators=(",", ":"))
    bad_edu = {"body": raw, "signature": encoded(left.sign(raw.encode())),
        "receipt": encoded(right.sign(b"steer-nearby-receipt-v1\n" + raw.encode()))}
    assert (await client.post('/v1/share/import', headers=actor(2), json=bad_edu)).status_code == 422

    # Direct document content download downgrades active MIME types to application/octet-stream + nosniff.
    html_path = tmp_path / "page.html"
    html_path.write_bytes(data)
    async with app.db.session_factory() as s:
        doc = DocumentRecord(user_id="u1", filename="page.html", mime_type="text/html", extension=".html",
            storage_path=str(html_path), size_bytes=len(data), sha256=hashlib.sha256(data).hexdigest(), status="ready")
        s.add(doc)
        await s.commit()
        doc_id = doc.id
    dl = await client.get(f"/v1/documents/{doc_id}/content", headers=actor(1))
    assert dl.status_code == 200
    assert dl.headers["content-type"].startswith("application/octet-stream")
    assert dl.headers["x-content-type-options"] == "nosniff"
