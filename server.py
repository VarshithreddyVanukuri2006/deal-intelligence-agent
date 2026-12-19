"""Local-only deal journal with an optional Hindsight retain/reflect connector."""

from __future__ import annotations

import json
import os
import re
import threading
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parent
STATIC_FILES = {
    "/": ("static/index.html", "text/html; charset=utf-8"),
    "/styles.css": ("static/styles.css", "text/css; charset=utf-8"),
    "/app.js": ("static/app.js", "text/javascript; charset=utf-8"),
}
MAX_REQUEST_BYTES = 1_000_000
DEAL_FIELDS = (
    "deal_name",
    "stage",
    "stakeholder",
    "objection",
    "competitor",
    "pricing",
    "response",
    "outcome",
)


class HindsightError(Exception):
    """A surfaced Hindsight configuration or API error."""


class DealStore:
    """Small JSON-backed local store; the file is created only on first save."""

    def __init__(self, path: Path):
        self.path = path
        self._lock = threading.RLock()

    def list(self) -> list[dict[str, Any]]:
        with self._lock:
            if not self.path.exists():
                return []
            try:
                data = json.loads(self.path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError) as exc:
                raise ValueError(f"Could not read local deal data: {exc}") from exc
            if not isinstance(data, list) or not all(isinstance(item, dict) for item in data):
                raise ValueError("Local deal data must contain a JSON array of deal objects.")
            return data

    def save(self, deal: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            deals = self.list()
            existing_index = next(
                (index for index, item in enumerate(deals) if item.get("id") == deal["id"]),
                None,
            )
            if existing_index is None:
                deals.insert(0, deal)
            else:
                deals[existing_index] = deal
            self.path.parent.mkdir(parents=True, exist_ok=True)
            temporary_path = self.path.with_suffix(self.path.suffix + ".tmp")
            try:
                temporary_path.write_text(
                    json.dumps(deals, ensure_ascii=False, indent=2),
                    encoding="utf-8",
                )
                temporary_path.replace(self.path)
            except OSError as exc:
                raise ValueError(f"Could not save local deal data: {exc}") from exc
            return deal

    def delete(self, deal_id: str) -> bool:
        with self._lock:
            deals = self.list()
            remaining = [item for item in deals if item.get("id") != deal_id]
            if len(remaining) == len(deals):
                return False
            self.path.parent.mkdir(parents=True, exist_ok=True)
            temporary_path = self.path.with_suffix(self.path.suffix + ".tmp")
            try:
                temporary_path.write_text(
                    json.dumps(remaining, ensure_ascii=False, indent=2),
                    encoding="utf-8",
                )
                temporary_path.replace(self.path)
            except OSError as exc:
                raise ValueError(f"Could not update local deal data: {exc}") from exc
            return True


class HindsightClient:
    """Thin adapter for Hindsight's configured retain and reflect endpoints."""

    def __init__(
        self,
        base_url: str | None = None,
        bank_id: str | None = None,
        api_key: str | None = None,
        timeout: float = 12.0,
    ):
        configured_url = base_url if base_url is not None else os.environ.get("HINDSIGHT_BASE_URL", "")
        configured_bank = bank_id if bank_id is not None else os.environ.get("HINDSIGHT_BANK_ID", "")
        self.base_url = configured_url.rstrip("/")
        self.bank_id = configured_bank
        self.api_key = api_key if api_key is not None else os.environ.get("HINDSIGHT_API_KEY", "")
        self.timeout = timeout

    @property
    def configured(self) -> bool:
        return bool(self.base_url and self.bank_id)

    def retain(self, deal: dict[str, Any]) -> Any:
        content = "\n".join(
            f"{field.replace('_', ' ').title()}: {deal.get(field, '') or 'Not recorded'}"
            for field in DEAL_FIELDS
        )
        return self._post(
            "memories",
            {"items": [{"content": content}]},
        )

    def reflect(self, question: str) -> Any:
        return self._post("reflect", {"query": question})

    def _post(self, endpoint: str, payload: dict[str, Any]) -> Any:
        if not self.configured:
            raise HindsightError(
                "Hindsight is not configured. Set HINDSIGHT_BASE_URL and HINDSIGHT_BANK_ID."
            )
        parts = urlsplit(self.base_url)
        if parts.scheme not in ("http", "https") or not parts.netloc:
            raise HindsightError("HINDSIGHT_BASE_URL must be an absolute HTTP(S) URL.")
        if parts.username or parts.password or parts.query or parts.fragment:
            raise HindsightError(
                "HINDSIGHT_BASE_URL must not contain credentials, a query, or a fragment."
            )
        if self.api_key and parts.scheme != "https" and parts.hostname not in (
            "localhost",
            "127.0.0.1",
            "::1",
        ):
            raise HindsightError("Use HTTPS when sending HINDSIGHT_API_KEY to a non-local host.")

        bank = quote(self.bank_id, safe="")
        path = f"/v1/default/banks/{bank}/{endpoint}"
        request = Request(
            f"{self.base_url}{path}",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        if self.api_key:
            request.add_header("Authorization", f"Bearer {self.api_key}")
        try:
            with urlopen(request, timeout=self.timeout) as response:
                body = response.read().decode("utf-8")
        except HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")[:500]
            raise HindsightError(f"Hindsight returned HTTP {exc.code}: {detail}") from exc
        except (URLError, TimeoutError, OSError) as exc:
            raise HindsightError(f"Could not reach Hindsight: {exc}") from exc
        try:
            return json.loads(body) if body else {}
        except json.JSONDecodeError as exc:
            raise HindsightError("Hindsight returned a non-JSON response.") from exc


def _clean_deal(payload: Any, existing: dict[str, Any] | None = None) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise ValueError("Deal data must be a JSON object.")
    result = dict(existing or {})
    for field in DEAL_FIELDS:
        value = payload.get(field, result.get(field, ""))
        if not isinstance(value, str):
            raise ValueError(f"{field.replace('_', ' ').title()} must be text.")
        value = value.strip()
        if len(value) > 10_000:
            raise ValueError(f"{field.replace('_', ' ').title()} must be 10,000 characters or fewer.")
        result[field] = value
    if not result["deal_name"]:
        raise ValueError("Deal name is required.")
    result["id"] = (existing or {}).get("id") or str(uuid.uuid4())
    return result


class DealHandler(BaseHTTPRequestHandler):
    store = DealStore(Path(os.environ.get("DEAL_INTEL_DATA", ROOT / "data" / "deals.json")))
    hindsight = HindsightClient()

    def parse_request(self) -> bool:
        if not super().parse_request():
            return False
        host_header = self.headers.get("Host", "")
        try:
            host = urlsplit(f"//{host_header}").hostname
        except ValueError:
            host = None
        if host not in ("127.0.0.1", "localhost", "::1"):
            self.send_error(403, "This server accepts requests only from a loopback host.")
            return False
        return True

    def do_GET(self) -> None:
        if self.path == "/api/deals":
            try:
                self._json(200, {"deals": self.store.list()})
            except ValueError as exc:
                self._json(500, {"error": str(exc)})
            return
        if self.path == "/api/status":
            self._json(200, {"hindsight_configured": self.hindsight.configured})
            return
        static = STATIC_FILES.get(self.path)
        if static:
            file_path = ROOT / static[0]
            try:
                body = file_path.read_bytes()
            except OSError as exc:
                self._json(500, {"error": f"Could not read app asset: {exc}"})
                return
            self.send_response(200)
            self.send_header("Content-Type", static[1])
            self.send_header("Content-Length", str(len(body)))
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(body)
            return
        self._json(404, {"error": "Not found."})

    def do_POST(self) -> None:
        if self.path == "/api/deals":
            try:
                deal = _clean_deal(self._read_json())
                self.store.save(deal)
            except (ValueError, json.JSONDecodeError) as exc:
                self._json(400, {"error": str(exc)})
                return
            response: dict[str, Any] = {"deal": deal}
            if self._read_hindsight_flag():
                try:
                    response["hindsight"] = self.hindsight.retain(deal)
                except HindsightError as exc:
                    response["hindsight_warning"] = str(exc)
            self._json(201, response)
            return
        if self.path == "/api/reflect":
            try:
                payload = self._read_json()
                question = payload.get("question") if isinstance(payload, dict) else None
                if not isinstance(question, str) or not question.strip():
                    raise ValueError("Enter a question to reflect on.")
                if len(question) > 2_000:
                    raise ValueError("Question must be 2,000 characters or fewer.")
                answer = self.hindsight.reflect(question.strip())
            except HindsightError as exc:
                self._json(502, {"error": str(exc)})
                return
            except (ValueError, json.JSONDecodeError) as exc:
                self._json(400, {"error": str(exc)})
                return
            self._json(200, {"result": answer})
            return
        self._json(404, {"error": "Not found."})

    def do_PUT(self) -> None:
        match = re.fullmatch(r"/api/deals/([A-Za-z0-9-]+)", self.path)
        if not match:
            self._json(404, {"error": "Not found."})
            return
        deal_id = match.group(1)
        try:
            deals = self.store.list()
            existing = next((item for item in deals if item.get("id") == deal_id), None)
            if existing is None:
                self._json(404, {"error": "Deal not found."})
                return
            deal = _clean_deal(self._read_json(), existing)
            self.store.save(deal)
        except (ValueError, json.JSONDecodeError) as exc:
            self._json(400, {"error": str(exc)})
            return
        response: dict[str, Any] = {"deal": deal}
        if self._read_hindsight_flag():
            try:
                response["hindsight"] = self.hindsight.retain(deal)
            except HindsightError as exc:
                response["hindsight_warning"] = str(exc)
        self._json(200, response)

    def do_DELETE(self) -> None:
        match = re.fullmatch(r"/api/deals/([A-Za-z0-9-]+)", self.path)
        if not match:
            self._json(404, {"error": "Not found."})
            return
        try:
            deleted = self.store.delete(match.group(1))
        except ValueError as exc:
            self._json(500, {"error": str(exc)})
            return
        if not deleted:
            self._json(404, {"error": "Deal not found."})
            return
        self._json(200, {"deleted": True})

    def _read_json(self) -> Any:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError as exc:
            raise ValueError("Invalid Content-Length.") from exc
        if length <= 0 or length > MAX_REQUEST_BYTES:
            raise ValueError("Request body must be between 1 byte and 1 MB.")
        body = self.rfile.read(length)
        try:
            return json.loads(body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ValueError("Request body must be valid UTF-8 JSON.") from exc

    def _read_hindsight_flag(self) -> bool:
        return self.headers.get("X-Share-With-Hindsight", "").lower() == "true"

    def _json(self, status: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format: str, *args: Any) -> None:
        # Request paths are safe to log; form contents and credentials are never logged.
        super().log_message(format, *args)


def main() -> None:
    host = os.environ.get("DEAL_INTEL_HOST", "127.0.0.1")
    if host != "127.0.0.1":
        raise SystemExit("For privacy, DEAL_INTEL_HOST must be 127.0.0.1.")
    server = ThreadingHTTPServer((host, int(os.environ.get("DEAL_INTEL_PORT", "8000"))), DealHandler)
    print(f"Deal Intelligence Agent listening locally at http://{host}:{server.server_port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping local server.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
