import asyncio
import base64
import json

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey
from sqlalchemy import select

from steer.db import utcnow
from steer.people.models import Message, NearbyDevice
from tests.test_people_identity import actor, auth_env, people


def encoded(value):
    return base64.b64encode(value).decode()


async def enroll(client, number, install_id=None):
    install_id = install_id or ("phone-one-install" if number == 1 else f"phone-install-{number}")
    registered = await client.post('/v1/devices/register', headers=actor(number), json={"install_id": install_id, "platform": "android"})
    assert registered.status_code == 200, registered.text
    key = Ed25519PrivateKey.from_private_bytes(bytes([number]) * 32)
    sign = encoded(key.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw))
    box = encoded(X25519PrivateKey.from_private_bytes(bytes([number + 20]) * 32).public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw))
    device = str(number) * 32
    proof = encoded(key.sign(f"steer-nearby-enroll-v1\n{device}\n{sign}\n{box}".encode()))
    body = {"device_id": device, "sign_key": sign, "box_key": box, "proof": proof}
    body["install_id"] = install_id
    response = await client.post('/v1/people/nearby/devices', headers=actor(number), json=body)
    assert response.status_code == 200, response.text
    return key, response.json()


async def test_install_binding_and_targeted_phone_revocation(people):
    from steer.admin.models import Device
    from steer.admin.service import sign_out_device

    app, client = people
    sent = await delivery(client)
    key, registered = await enroll(client, 1, install_id="phone-one-install")
    cert = json.loads(registered["certificate"]["body"])
    body = {name: cert[name] for name in ("device_id", "sign_key", "box_key")}
    body["proof"] = encoded(key.sign(f"steer-nearby-enroll-v1\n{body['device_id']}\n{body['sign_key']}\n{body['box_key']}".encode()))
    # Existing keys cannot be moved to evade revocation, even to another registered installation.
    assert (await client.post('/v1/devices/register', json={"install_id": "phone-two-install", "platform": "android"})).status_code == 200
    assert (await client.post('/v1/people/nearby/devices', json={**body, "install_id": "phone-two-install"})).status_code == 409
    assert (await client.post('/v1/people/nearby/devices', json={**body, "install_id": "bad"})).status_code == 422
    assert (await client.post('/v1/people/nearby/devices', json=body)).status_code == 422
    async with app.db.session_factory() as s:
        row = await s.get(NearbyDevice, '1' * 32)
        assert row.install_id == "phone-one-install"
        s.add(NearbyDevice(id='f' * 32, user_id='u1', install_id='phone-two-install', sign_key=row.sign_key, box_key=row.box_key))
        s.add(NearbyDevice(id='e' * 32, user_id='u1', sign_key=row.sign_key, box_key=row.box_key))
        phone = await s.scalar(select(Device).where(Device.user_id == 'u1', Device.install_id == 'phone-one-install'))
        await sign_out_device(s, phone)
        await s.commit()
    # Even the other recipient cannot upload a signed delivery from the revoked phone.
    assert (await client.post('/v1/people/nearby/reconcile', headers=actor(2), json=sent)).status_code == 403
    # Without a pairing certificate or mutual connection, arbitrary stranger device IDs are never disclosed.
    unpaired = (await client.post('/v1/people/nearby/devices/check', json={"devices": ['1' * 32, 'f' * 32, 'e' * 32, '2' * 32]})).json()
    assert unpaired == {'1' * 32: False, 'f' * 32: True, 'e' * 32: False, '2' * 32: False}
    # Presenting u2's server-signed pairing certificate authorizes checking u2's revocation status.
    _, reg2 = await enroll(client, 2)
    paired = (await client.post('/v1/people/nearby/devices/check',
        json={"devices": ['1' * 32, 'f' * 32, 'e' * 32, '2' * 32], "certificates": [reg2["certificate"]]})).json()
    assert paired == {'1' * 32: False, 'f' * 32: True, 'e' * 32: False, '2' * 32: True}


async def test_nearby_enrollment_requires_registered_current_account_install(people):
    from steer.admin.models import Device

    app, client = people
    key, result = await enroll(client, 1)
    cert = json.loads(result['certificate']['body'])
    body = {name: cert[name] for name in ('device_id', 'sign_key', 'box_key')}
    body['device_id'] = 'd' * 32
    body['proof'] = encoded(key.sign(f"steer-nearby-enroll-v1\n{body['device_id']}\n{body['sign_key']}\n{body['box_key']}".encode()))
    for install in ['not-registered', 'another-users-install']:
        if install.startswith('another'):
            await client.post('/v1/devices/register', headers=actor(2), json={'install_id': install, 'platform': 'ios'})
        response = await client.post('/v1/people/nearby/devices', json={**body, 'install_id': install})
        assert response.status_code == 403 and response.json()['detail']['code'] == 'activation_required'
    async with app.db.session_factory() as s:
        device = await s.scalar(select(Device).where(Device.user_id == 'u1', Device.install_id == 'phone-one-install'))
        device.signed_out_at = utcnow()
        await s.commit()
    assert (await client.post('/v1/people/nearby/devices', json={**body, 'install_id': 'phone-one-install'})).status_code == 403


async def delivery(client, kind="text", payload=None, message_id="a" * 32):
    left, registered = await enroll(client, 1)
    right, _ = await enroll(client, 2)
    body = json.dumps({"v": 1, "realm": registered["authority"]["realm"], "id": message_id,
        "from_user": "u1", "to_user": "u2", "from_device": "1" * 32, "to_device": "2" * 32,
        "created_at": utcnow().isoformat(), "kind": kind, "payload": payload or {"text": "Delivered without Internet"}}, separators=(",", ":"))
    return {"body": body, "signature": encoded(left.sign(body.encode())),
        "receipt": encoded(right.sign(b"steer-nearby-receipt-v1\n" + body.encode()))}


async def test_enrollment_proof_attestation_and_cross_account_reassignment(people):
    _, client = people
    key, result = await enroll(client, 1)
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
    Ed25519PublicKey.from_public_bytes(base64.b64decode(result["authority"]["public_key"])).verify(
        base64.b64decode(result["certificate"]["signature"]), result["certificate"]["body"].encode())
    cert = json.loads(result["certificate"]["body"])
    assert cert["user_id"] == "u1" and cert["handle"] == "alice"
    body = {name: cert[name] for name in ("device_id", "sign_key", "box_key")}
    body["proof"] = encoded(key.sign(f"steer-nearby-enroll-v1\n{body['device_id']}\n{body['sign_key']}\n{body['box_key']}".encode()))
    await client.post('/v1/devices/register', headers=actor(2), json={"install_id": "phone-install-2", "platform": "android"})
    body["install_id"] = 'phone-install-2'
    assert (await client.post('/v1/people/nearby/devices', headers=actor(2), json=body)).status_code == 409
    body["proof"] = encoded(b'x' * 64)
    assert (await client.post('/v1/people/nearby/devices', json=body)).status_code == 403


async def test_sender_and_receiver_reconcile_one_canonical_message(people):
    app, client = people
    # Without connection or allow_message_requests, reconcile must NOT force-create a request_accepted room.
    sent = await delivery(client)
    assert (await client.post('/v1/people/nearby/reconcile', json=sent)).status_code == 403
    assert (await client.post('/v1/people/nearby/reconcile', headers=actor(2), json=sent)).status_code == 403
    # When receiver allows message requests, reconcile creates a pending request room (request_accepted=False, calls blocked).
    await client.put('/v1/people/me', headers=actor(2), json={"allow_message_requests": True})
    response = await client.post('/v1/people/nearby/reconcile', headers=actor(2), json=sent)
    assert response.status_code == 200, response.text
    room = response.json()["conversation_id"]
    assert response.json()["duplicate"] is False
    # Internet calls are still blocked until the receiver accepts the request or connects.
    assert (await client.post(f'/v1/people/conversations/{room}/calls', json={})).status_code in (403, 422)
    repeated = await client.post('/v1/people/nearby/reconcile', json=sent)
    assert repeated.status_code == 200 and repeated.json()["duplicate"] is True
    for user in (1, 2):
        messages = (await client.get(f'/v1/people/conversations/{room}/messages', headers=actor(user))).json()["messages"]
        assert len(messages) == 1 and messages[0]["id"] == 'a' * 32
        assert messages[0]["user_id"] == 'u1' and messages[0]["text"] == 'Delivered without Internet'
    async with app.db.session_factory() as s:
        assert len((await s.scalars(select(Message).where(Message.id == 'a' * 32))).all()) == 1


async def test_forged_receipt_tamper_other_account_and_revocation_rejected(people):
    _, client = people
    sent = await delivery(client)
    for changes in ({"receipt": encoded(b'x' * 64)}, {"body": sent["body"].replace('Delivered', 'Altered')}):
        assert (await client.post('/v1/people/nearby/reconcile', json={**sent, **changes})).status_code == 403
    assert (await client.post('/v1/people/nearby/reconcile', headers=actor(3), json=sent)).status_code == 403
    _, reg2 = await enroll(client, 2)
    assert (await client.delete('/v1/people/nearby/devices/' + '2' * 32)).status_code == 404
    assert (await client.delete('/v1/people/nearby/devices/' + '2' * 32, headers=actor(2))).status_code == 200
    registered = await client.post('/v1/people/nearby/devices/check',
        json={"devices": ['1' * 32, '2' * 32, '0' * 32], "certificates": [reg2["certificate"]]})
    assert registered.status_code == 200 and registered.json() == {'1' * 32: True, '2' * 32: False, '0' * 32: False}
    assert (await client.post('/v1/people/nearby/reconcile', json=sent)).status_code == 403


async def test_blocks_and_left_memberships_are_not_bypassed(people):
    _, client = people
    req = (await client.post('/v1/people/connections', json={"handle": "bobby"})).json()["id"]
    await client.post(f'/v1/people/connections/{req}/accept', headers=actor(2))
    sent = await delivery(client)
    first = (await client.post('/v1/people/nearby/reconcile', json=sent)).json()
    await client.post(f"/v1/people/conversations/{first['conversation_id']}/leave", headers=actor(2))
    fresh = await delivery(client, message_id='b' * 32)
    assert (await client.post('/v1/people/nearby/reconcile', json=fresh)).status_code == 404
    await client.post('/v1/people/blocks', headers=actor(2), json={"user_id": "u1"})
    assert (await client.post('/v1/people/nearby/reconcile', json=sent)).status_code == 403


async def test_classroom_import_is_receiver_owned_and_idempotent(people):
    app, client = people
    bundle = {"kind": "notes", "title": "Offline class notes", "payload": {"text": "A lesson"},
        "owner_id": "u1", "code": "ABCDEF", "version": 999}
    sent = await delivery(client, kind="bundle", payload={"bundle": bundle})
    assert (await client.post('/v1/people/nearby/reconcile', json=sent)).status_code == 403
    response = await client.post('/v1/people/nearby/reconcile', headers=actor(2), json=sent)
    assert response.status_code == 200, response.text
    share_id = response.json()["share_id"]
    repeated = await client.post('/v1/people/nearby/reconcile', headers=actor(2), json=sent)
    assert repeated.json()["share_id"] == share_id and repeated.json()["duplicate"]
    from steer.education.models import EduShare
    async with app.db.session_factory() as s:
        row = await s.get(EduShare, share_id)
        assert row.owner_id == 'u2' and row.code != 'ABCDEF' and row.version == 1


async def test_simultaneous_import_deduplicates(people):
    _, client = people
    req = (await client.post('/v1/people/connections', json={"handle": "bobby"})).json()["id"]
    await client.post(f'/v1/people/connections/{req}/accept', headers=actor(2))
    sent = await delivery(client)
    replies = await asyncio.gather(client.post('/v1/people/nearby/reconcile', json=sent),
        client.post('/v1/people/nearby/reconcile', headers=actor(2), json=sent))
    assert [r.status_code for r in replies] == [200, 200]
    assert sorted(r.json()["duplicate"] for r in replies) == [False, True]
