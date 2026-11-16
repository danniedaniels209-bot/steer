import re

from sqlalchemy import select, update

from steer.agent.tools import ToolInputError
from steer.db import new_id, utcnow
from steer.tools.messaging import Draft

from .credentials import account_scope
from .models import Delivery, SMTPAccount
from .transports import DeliveryFailure, mailbox


def allowed_host(engine, host):
    allowed = {item.strip().lower() for item in engine.settings.outbound_smtp_hosts.split(",") if item.strip()}
    if not re.fullmatch(r"[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?", host) or host not in allowed:
        raise ToolInputError("SMTP host is not in STEER_OUTBOUND_SMTP_HOSTS")


async def account_for(s, user):
    return await s.scalar(select(SMTPAccount).where(SMTPAccount.user_id == user))


async def cancel_pending(s, account):
    draft_ids = select(Delivery.draft_id).where(Delivery.account_id == account.id, Delivery.user_id == account.user_id, Delivery.status == "pending")
    await s.execute(update(Draft).where(Draft.user_id == account.user_id, Draft.id.in_(draft_ids))
        .values(status="failed").execution_options(synchronize_session=False))
    await s.execute(update(Delivery).where(Delivery.account_id == account.id, Delivery.user_id == account.user_id, Delivery.status == "pending")
        .values(status="cancelled", error_code="smtp_account_changed", payload_ciphertext="", finished_at=utcnow())
        .execution_options(synchronize_session=False))


async def save_account(engine, s, user, info):
    engine.cipher.ready()
    host = info["host"].strip().lower()
    allowed_host(engine, host)
    if (info["tls_mode"], info["port"]) not in (("ssl", 465), ("starttls", 587)):
        raise ToolInputError("use ssl on port465 or starttls on port587")
    try:
        from_email = mailbox(info["from_email"])
    except DeliveryFailure as exc:
        raise ToolInputError(exc.code) from None
    username, password = info["username"].strip(), info["password"]
    if not username or not password or re.search(r"[\r\n\x00]", username + password):
        raise ToolInputError("SMTP credentials cannot be blank or contain control line breaks")
    row = await account_for(s, user)
    if row is None:
        row = SMTPAccount(id=new_id(), user_id=user, generation=1)
        s.add(row)
    else:
        await cancel_pending(s, row)
        row.generation += 1
    row.host, row.port, row.tls_mode = host, info["port"], info["tls_mode"]
    row.username, row.from_email, row.enabled = username, from_email, True
    row.credential_ciphertext = engine.cipher.seal(account_scope(row), {"password": password})
    await s.commit()
    return row
