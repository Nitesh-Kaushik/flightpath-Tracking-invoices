#!/usr/bin/env python3
"""
HTTP helpers for the Flipkart Suite smoke desktop client.

Talks to either:
  - Local API:  http://127.0.0.1:4000
  - VPS (web):  https://flipkart.flightpath.co.in   (same-origin /api proxy)
  - VPS (API):  https://api.flipkart.flightpath.co.in

New joiners: this is intentionally stdlib-only (urllib) so the EXE
has no pip runtime deps beyond what PyInstaller bundles.
"""
from __future__ import annotations

import json
import ssl
import urllib.error
import urllib.request
from typing import Any


# Presets shown in the GUI dropdown
PRESETS: dict[str, str] = {
    "Local API (localhost:4000)": "http://127.0.0.1:4000",
    "VPS Web (flipkart.flightpath.co.in)": "https://flipkart.flightpath.co.in",
    "VPS API (api.flipkart.flightpath.co.in)": "https://api.flipkart.flightpath.co.in",
}


class ApiError(Exception):
    def __init__(self, message: str, status: int | None = None, body: str = ""):
        super().__init__(message)
        self.status = status
        self.body = body


def _ssl_context() -> ssl.SSLContext:
    # Default cert verification; corporate proxies may need custom CA later.
    return ssl.create_default_context()


def request_json(
    base_url: str,
    method: str,
    path: str,
    *,
    token: str | None = None,
    body: dict[str, Any] | None = None,
    timeout: float = 30.0,
) -> Any:
    """JSON request against Flipkart API. path must start with /api/..."""
    url = base_url.rstrip("/") + path
    data = None if body is None else json.dumps(body).encode("utf-8")
    headers = {"Accept": "application/json", "User-Agent": "FlipkartSuite-Smoke/1.0"}
    if body is not None:
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"

    req = urllib.request.Request(url, data=data, headers=headers, method=method.upper())
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=_ssl_context()) as resp:
            raw = resp.read().decode("utf-8") or "null"
            return json.loads(raw)
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(err_body)
            msg = parsed.get("error") or parsed.get("message") or err_body
        except Exception:
            msg = err_body or str(exc)
        raise ApiError(f"HTTP {exc.code}: {msg}", status=exc.code, body=err_body) from exc
    except urllib.error.URLError as exc:
        raise ApiError(f"Cannot reach {url}: {exc.reason}") from exc


def health(base_url: str) -> dict[str, Any]:
    """GET /health — works on API host; web host may 404 (that is OK)."""
    try:
        return request_json(base_url, "GET", "/health", timeout=10.0)
    except ApiError:
        # Web origin may not expose /health; try /api via a cheap auth probe later.
        return {"ok": False, "note": "health endpoint not available on this base URL"}


def login(base_url: str, email: str, password: str) -> dict[str, Any]:
    """POST /api/auth/login → { accessToken, refreshToken, user }"""
    return request_json(
        base_url,
        "POST",
        "/api/auth/login",
        body={"email": email, "password": password},
    )


def list_accounts(base_url: str, access_token: str) -> list[dict[str, Any]]:
    """GET /api/accounts — requires flipkartAccounts permission."""
    data = request_json(base_url, "GET", "/api/accounts", token=access_token)
    if isinstance(data, list):
        return data
    if isinstance(data, dict) and isinstance(data.get("accounts"), list):
        return data["accounts"]
    raise ApiError("Unexpected /api/accounts response shape")
