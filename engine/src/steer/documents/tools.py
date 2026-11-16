"""Agent tools for listing and searching user-uploaded documents."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry
from steer.documents.service import list_documents, search_documents

if TYPE_CHECKING:
    from steer.app_context import AppContext


def _serialize_doc(doc) -> dict[str, Any]:
    return {
        "id": doc.id,
        "filename": doc.filename,
        "mime_type": doc.mime_type,
        "extension": doc.extension,
        "size_bytes": doc.size_bytes,
        "status": doc.status,
        "chunk_count": doc.chunk_count,
        "created_at": doc.created_at.isoformat() if doc.created_at else None,
    }


def register_tools(registry: ToolRegistry, app: "AppContext") -> None:
    """Register documents_search and documents_list."""

    @registry.tool(
        name="documents_search",
        description=(
            "Search the user's uploaded documents (.txt, .md, and indexed PDFs) using semantic "
            "vector similarity with keyword fallback."
        ),
        parameters={
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "Question or search terms."},
                "document_id": {"type": "string", "description": "Optional single document ID to scope search."},
                "limit": {"type": "integer", "minimum": 1, "maximum": 20},
            },
            "required": ["query"],
        },
        permission=Permission.AUTO,
        engine="documents",
    )
    async def documents_search(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        query = str(args.get("query") or "").strip()
        if not query:
            raise ToolInputError("Search query cannot be empty.")
        gateway = ctx.app.gateway if ctx.app else app.gateway
        hits = await search_documents(
            ctx.session,
            ctx.user_id,
            query,
            document_id=args.get("document_id"),
            limit=int(args.get("limit", 5)),
            gateway=gateway,
        )
        return {
            "count": len(hits),
            "hits": [
                {
                    "document_id": hit.chunk.document_id,
                    "filename": hit.document.filename if hit.document else None,
                    "chunk_index": hit.chunk.chunk_index,
                    "score": hit.score,
                    "match_type": hit.match_type,
                    "content": hit.chunk.content,
                }
                for hit in hits
            ],
        }

    @registry.tool(
        name="documents_list",
        description="List documents uploaded by the user.",
        parameters={
            "type": "object",
            "properties": {
                "limit": {"type": "integer", "minimum": 1, "maximum": 200},
            },
        },
        permission=Permission.AUTO,
        engine="documents",
    )
    async def documents_list(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        docs = await list_documents(ctx.session, ctx.user_id, limit=int(args.get("limit", 50)))
        return {"count": len(docs), "documents": [_serialize_doc(d) for d in docs]}
