from __future__ import annotations

from urllib.parse import urlparse
from uuid import uuid4

from workers import Response, WorkerEntrypoint

from capabilities import capabilities_payload
from health import check_schema_readiness


class Default(WorkerEntrypoint):
    """Python parity shell for two low-risk public OPoint contracts."""

    async def fetch(self, request):
        method = request.method.upper()
        path = urlparse(request.url).path
        request_id = request.headers.get("cf-ray") or uuid4().hex

        if method == "GET" and path == "/health":
            status, payload = await check_schema_readiness(self.env.DB, request_id)
            return Response.json(payload, status=status)

        if method == "GET" and path == "/v1/capabilities":
            return Response.json(capabilities_payload(request_id), status=200)

        if method == "OPTIONS":
            return Response.json(
                {"error": "method_not_allowed", "requestId": request_id},
                status=405,
            )

        return Response.json(
            {"error": "not_found", "requestId": request_id},
            status=404,
        )
