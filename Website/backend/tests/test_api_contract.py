"""
Contract test between the API and its two clients.

Every endpoint path written in the web app (Website/frontend/src) and the
mobile app (Mobile/src) must resolve to a real Django route, so a renamed or
removed URL fails CI instead of failing in a user's hands.
"""
import re
import uuid
from pathlib import Path

import pytest
from django.urls import Resolver404, resolve

REPO = Path(__file__).resolve().parents[3]
CLIENTS = {
    "web": REPO / "Website" / "frontend" / "src",
    "mobile": REPO / "Mobile" / "src",
}
API_PREFIX = "/api/v1"
TOP_LEVEL = "auth|core|inventory|orders|finance|records|production|predictions|reports"
LITERAL = re.compile(r"""[`"'](/(?:""" + TOP_LEVEL + r""")/[^`"'\s]*)[`"']""")
PDF_CALL = re.compile(r"""downloadPdf\(\s*[`"']([^`"']+)[`"']""")
EXPORT_CALL = re.compile(r"""exportTable\(\s*[`"'](\w+)[`"']""")
PLACEHOLDER = re.compile(r"\$\{([^}]+)\}")
# Strings that are not API calls: SWR cache-key prefixes and in-app navigation targets.
NOT_ENDPOINTS = re.compile(r"(refreshKeys|startsWith|router\.(push|replace|navigate))\([^)]*\)|href=\{?[`\"'][^`\"']*[`\"']")


def _normalise(path: str) -> str | None:
    path = path.split("?")[0]
    names = PLACEHOLDER.findall(path)
    if any("id" not in name.lower() for name in names):
        return None  # generic helper such as `/reports/export/${kind}/`; its call sites are checked instead
    path = PLACEHOLDER.sub("{id}", path)
    return path if path.endswith("/") else path + "/"


def _resolves(path: str) -> bool:
    for value in (str(uuid.uuid4()), "1"):
        try:
            resolve(API_PREFIX + path.replace("{id}", value))
            return True
        except Resolver404:
            continue
    return False


def _client_paths(root: Path) -> set[str]:
    paths: set[str] = set()
    for file in root.rglob("*.ts*"):
        text = NOT_ENDPOINTS.sub("", file.read_text(encoding="utf-8"))
        paths.update(_normalise(p) for p in LITERAL.findall(text))
        paths.update(_normalise(f"/reports/pdf/{p}") for p in PDF_CALL.findall(text))
        paths.update(_normalise(f"/reports/export/{p}/") for p in EXPORT_CALL.findall(text))
    paths.discard(None)
    return paths


@pytest.mark.parametrize("client", sorted(CLIENTS))
def test_client_source_is_present(client):
    assert CLIENTS[client].is_dir(), f"{client} sources not found at {CLIENTS[client]}"
    assert len(_client_paths(CLIENTS[client])) >= 10


@pytest.mark.parametrize(
    "client,path",
    sorted((name, p) for name, root in CLIENTS.items() if root.is_dir() for p in _client_paths(root)),
)
def test_every_client_endpoint_exists(client, path):
    assert _resolves(path), f"{client} app calls {path}, which the API does not define"
