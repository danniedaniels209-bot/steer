"""Tiny, safe template renderer plus built-in templates. No eval, no code in templates.

Syntax
  {{field}}                     value; missing -> "[field]" and reported in missing_fields
  {{field|default text}}        literal default when missing
  {{field|@other.field}}        falls back to another field (chainable: {{a|@b|@c|text}})
  {{#each items}} {{this.x}} {{index}} {{/each}}     repeat for a list
  {{#if field}} ... {{/if}}     only when the field is present and truthy
"""

from __future__ import annotations

import re
from typing import Any

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.agent.tools import ToolInputError

from .models import GeneratedDocument, Profile, Template

VAR = re.compile(r"\{\{\s*([a-zA-Z_][\w.]*)\s*((?:\|[^}|]*)*)\}\}")
EACH = re.compile(r"\{\{#each\s+([a-zA-Z_][\w.]*)\s*\}\}(.*?)\{\{/each\}\}", re.S)
IF = re.compile(r"\{\{#if\s+([a-zA-Z_][\w.]*)\s*\}\}(.*?)\{\{/if\}\}", re.S)
MAX_BODY = 50_000
MAX_ITEMS = 500


def _lookup(path: str, scope: dict[str, Any]) -> tuple[bool, Any]:
    cur: Any = scope
    for part in path.split("."):
        if isinstance(cur, dict) and part in cur:
            cur = cur[part]
        else:
            return False, None
    return True, cur


def _present(v: Any) -> bool:
    return v is not None and v != "" and v != [] and v != {}


def _fmt(v: Any) -> str:
    if isinstance(v, bool):
        return "yes" if v else "no"
    if isinstance(v, float):
        return f"{v:,.2f}"
    if isinstance(v, int):
        return f"{v:,}" if abs(v) >= 10000 else str(v)
    return str(v)


def _render_vars(text: str, scope: dict[str, Any], missing: list[str]) -> str:
    def sub(m: re.Match) -> str:
        ok, v = _lookup(m.group(1), scope)
        if ok and _present(v):
            return _fmt(v)
        for alt in [a.strip() for a in m.group(2).split("|")[1:]] if m.group(2) else []:
            if alt.startswith("@"):
                ok2, v2 = _lookup(alt[1:], scope)
                if ok2 and _present(v2):
                    return _fmt(v2)
            else:
                return alt  # literal default (may be empty)
        missing.append(m.group(1))
        return f"[{m.group(1)}]"

    return VAR.sub(sub, text)


def render(body: str, values: dict[str, Any]) -> tuple[str, list[str]]:
    if len(body) > MAX_BODY:
        raise ToolInputError("template is too long")
    missing: list[str] = []

    def do_each(m: re.Match) -> str:
        ok, items = _lookup(m.group(1), values)
        if not ok or not isinstance(items, list):
            missing.append(m.group(1))
            return ""
        out = []
        for i, item in enumerate(items[:MAX_ITEMS], 1):
            scope = {**values, "this": item if isinstance(item, dict) else {"value": item}, "index": i}
            inner = IF.sub(lambda mm: mm.group(2) if _present(_lookup(mm.group(1), scope)[1]) else "", m.group(2))
            out.append(_render_vars(inner, scope, missing))
        return "".join(out)

    text = EACH.sub(do_each, body)
    text = IF.sub(lambda m: m.group(2) if _present(_lookup(m.group(1), values)[1]) else "", text)
    text = _render_vars(text, values, missing)
    return text, sorted(set(missing))


def placeholders(body: str) -> list[str]:
    names = {m.group(1) for m in VAR.finditer(body) if not m.group(1).startswith(("this.", "index", "profile."))}
    names |= {m.group(1) for m in EACH.finditer(body)}
    names |= {m.group(1) for m in IF.finditer(body) if not m.group(1).startswith(("this.", "profile."))}
    return sorted(names)


LINE_ITEMS = """| # | Description | Qty | Unit price | Total |
|---|---|---|---|---|
{{#each items}}| {{index}} | {{this.description}} | {{this.quantity}} | {{this.unit_price}} | {{this.total}} |
{{/each}}"""

BUILT_IN: list[dict[str, Any]] = [
    {
        "name": "Quotation",
        "category": "quote",
        "description": "Price quotation with line items, discount and tax. Compute numbers with calc_quotation first.",
        "body": "# Quotation {{quote_number|Q-0001}}\n\n**From:** {{profile.business_name|@profile.full_name}}\n{{#if profile.address}}{{profile.address}}\n{{/if}}{{#if profile.phone}}Phone: {{profile.phone}}\n{{/if}}\n**To:** {{client_name}}\n**Date:** {{date}}   **Valid until:** {{valid_until|30 days from the date above}}\n\n"
        + LINE_ITEMS
        + "\n**Subtotal:** {{currency|}} {{subtotal}}\n{{#if discount}}**Discount:** {{currency|}} {{discount}}\n{{/if}}{{#if tax}}**Tax:** {{currency|}} {{tax}}\n{{/if}}**Total:** {{currency|}} {{total}}\n\n{{notes|Thank you for your business.}}\n",
    },
    {
        "name": "Invoice",
        "category": "invoice",
        "description": "Invoice with payment details from the profile.",
        "body": "# Invoice {{invoice_number}}\n\n**From:** {{profile.business_name|@profile.full_name}}\n**To:** {{client_name}}\n**Issued:** {{date}}   **Due:** {{due_date}}\n\n"
        + LINE_ITEMS
        + "\n**Total due:** {{currency|}} {{total}}\n\n**Pay to:** {{profile.bank_name}} · {{profile.account_name|@profile.full_name}} · {{profile.account_number}}\n{{notes|Please quote the invoice number when paying.}}\n",
    },
    {
        "name": "Formal letter",
        "category": "letter",
        "description": "Formal letter with sender and recipient blocks.",
        "body": "{{profile.full_name}}\n{{profile.address|}}\n{{profile.email|}}\n\n{{date}}\n\n{{recipient_name}}\n{{recipient_address|}}\n\nDear {{salutation|@recipient_name}},\n\n**Re: {{subject}}**\n\n{{body}}\n\nYours sincerely,\n\n{{profile.full_name}}\n",
    },
    {
        "name": "Meeting notes",
        "category": "report",
        "description": "Minutes with attendees, decisions and action items.",
        "body": "# {{title}}\n**Date:** {{date}}   **Attendees:** {{attendees}}\n\n## Summary\n{{summary}}\n\n## Decisions\n{{#each decisions}}- {{this.value}}\n{{/each}}\n## Action items\n{{#each actions}}- [ ] {{this.task}} ({{this.owner|unassigned}}, due {{this.due|TBC}})\n{{/each}}",
    },
    {
        "name": "CV",
        "category": "cv",
        "description": "One-page CV from the profile and the experience the user gives. Never invent experience.",
        "body": "# {{profile.full_name}}\n{{profile.email|}} · {{profile.phone|}} · {{profile.location|}}\n\n## Summary\n{{summary}}\n\n## Experience\n{{#each experience}}**{{this.role}}**, {{this.company}} ({{this.period}})\n{{this.highlights|}}\n\n{{/each}}## Education\n{{#each education}}- {{this.qualification}}, {{this.institution}} ({{this.year|}})\n{{/each}}\n## Skills\n{{skills}}\n",
    },
    {
        "name": "Site report",
        "category": "report",
        "description": "Field or site visit report for trades, inspections and deliveries.",
        "body": "# Site report: {{site}}\n**Date:** {{date}}   **By:** {{profile.full_name}}   **Client:** {{client_name|}}\n\n## Observations\n{{#each observations}}{{index}}. {{this.value}}\n{{/each}}\n## Issues found\n{{#each issues}}- **{{this.severity|medium}}**: {{this.description}}\n{{/each}}\n## Recommended actions\n{{#each actions}}- {{this.value}}\n{{/each}}\n{{notes|}}\n",
    },
]


async def ensure_built_in(s: AsyncSession) -> int:
    existing = {t.name: t for t in (await s.scalars(select(Template).where(Template.user_id == ""))).all()}
    added = 0
    for t in BUILT_IN:
        cur = existing.get(t["name"])
        if cur is None:
            s.add(Template(user_id="", name=t["name"], category=t["category"], description=t["description"], body=t["body"], fields=[{"name": p} for p in placeholders(t["body"])]))
            added += 1
        elif cur.body != t["body"]:  # keep built-ins current
            cur.body, cur.description, cur.fields = t["body"], t["description"], [{"name": p} for p in placeholders(t["body"])]
    await s.commit()
    return added


async def list_templates(s: AsyncSession, user_id: str, category: str | None = None) -> list[Template]:
    q = select(Template).where(or_(Template.user_id == user_id, Template.user_id == ""))
    if category:
        q = q.where(Template.category == category)
    return list((await s.scalars(q.order_by(Template.user_id.desc(), Template.name))).all())


async def find_template(s: AsyncSession, user_id: str, id_or_name: str) -> Template | None:
    t = await s.get(Template, id_or_name)
    if t and t.user_id in ("", user_id):
        return t
    rows = list((await s.scalars(select(Template).where(or_(Template.user_id == user_id, Template.user_id == ""), Template.name.ilike(id_or_name.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_"), escape="\\")))).all())
    rows.sort(key=lambda r: r.user_id == "")  # user's own template wins over a built-in of the same name
    return rows[0] if rows else None


async def save_template(s: AsyncSession, user_id: str, name: str, body: str, category: str = "general", description: str | None = None) -> Template:
    if not name.strip() or not body.strip():
        raise ToolInputError("name and body are required")
    render(body, {})  # validates size and syntax
    t = Template(user_id=user_id, name=name.strip()[:128], body=body, category=category, description=description, fields=[{"name": p} for p in placeholders(body)])
    s.add(t)
    await s.flush()
    return t


async def get_profile(s: AsyncSession, user_id: str) -> dict[str, Any]:
    p = await s.get(Profile, user_id)
    return dict(p.data) if p else {}


async def update_profile(s: AsyncSession, user_id: str, data: dict[str, Any], replace: bool = False) -> dict[str, Any]:
    if not isinstance(data, dict):
        raise ToolInputError("profile data must be an object")
    p = await s.get(Profile, user_id)
    if p is None:
        p = Profile(user_id=user_id, data={})
        s.add(p)
    merged = dict(data) if replace else {**p.data, **data}
    p.data = {k: v for k, v in merged.items() if v is not None}
    await s.flush()
    return dict(p.data)


async def fill(s: AsyncSession, user_id: str, template: Template, values: dict[str, Any], title: str | None = None, save: bool = True) -> dict[str, Any]:
    profile = await get_profile(s, user_id)
    scope = {**values, "profile": {**profile, **(values.get("profile") or {})}}
    body, missing = render(template.body, scope)
    doc_id = None
    doc_title = title or f"{template.name} {values.get('date', '')}".strip()
    if save:
        doc = GeneratedDocument(user_id=user_id, template_id=template.id, title=doc_title, body=body, values=values)
        s.add(doc)
        await s.flush()
        doc_id = doc.id
    return {"title": doc_title, "body": body, "missing_fields": missing, "document_id": doc_id}


async def list_documents(s: AsyncSession, user_id: str, limit: int = 50) -> list[GeneratedDocument]:
    q = select(GeneratedDocument).where(GeneratedDocument.user_id == user_id).order_by(GeneratedDocument.created_at.desc()).limit(min(max(limit, 1), 200))
    return list((await s.scalars(q)).all())


async def get_document(s: AsyncSession, user_id: str, doc_id: str) -> GeneratedDocument | None:
    d = await s.get(GeneratedDocument, doc_id)
    return d if d and d.user_id == user_id else None
