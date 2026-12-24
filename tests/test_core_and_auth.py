import asyncio
import hashlib

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.core.config import settings
from app.core.database import AsyncSessionLocal
from app.core.security import get_password_hash, needs_password_rehash, verify_password
from app.models.user import User, UserRole
from conftest import login


def test_health_and_blocked_docs(client: TestClient):
    r_health = client.get("/health")
    assert r_health.status_code == 200
    body = r_health.json()
    assert body["status"] == "online"
    assert body["database"]["connected"] is True

    for blocked in ["/docs", "/redoc", "/openapi.json", "/edugate/docs"]:
        assert client.get(blocked).status_code == 404


def test_path_traversal_blocked(client: TestClient):
    assert client.get("/css/../../core/config.py").status_code == 404
    assert client.get("/js/../../main.py").status_code == 404
    assert client.get("/assets/../../../README.md").status_code == 404


def test_password_hashing_bcrypt_and_legacy_upgrade():
    hashed = get_password_hash("StrongPass123!")
    assert hashed.startswith("$2")
    assert verify_password("StrongPass123!", hashed)
    assert not verify_password("WrongPass", hashed)
    assert not needs_password_rehash(hashed)


def test_unauthenticated_endpoints_rejected(client: TestClient):
    assert client.post("/api/v1/students/verify-gov-id", json={"doc_number": "12345"}).status_code == 401
    assert client.post(
        "/api/v1/students/upload-photo-base64",
        json={"student_id": "abc", "image_base64": "AAAA"},
    ).status_code == 401
    assert client.get("/api/v1/attendance/today").status_code == 401
    assert client.get("/api/v1/admin/stats").status_code == 401


def test_portal_pages_and_legacy_hash_upgrade_and_bot_secret(client: TestClient):
    # All portal entry points render cleanly with expected initial portal injection
    for route, expected_marker in [
        ("/", "EDUGATE"),
        ("/admin", 'window.EDUGATE_INITIAL_PORTAL = "admin"'),
        ("/edu", 'window.EDUGATE_INITIAL_PORTAL = "monitoring"'),
        ("/school", 'window.EDUGATE_INITIAL_PORTAL = "school"'),
        ("/presentation", "EDUGATE"),
    ]:
        r = client.get(route)
        assert r.status_code == 200, route
        assert expected_marker in r.text

    # Legacy SHA-256 password hash verifies and upgrades transparently to bcrypt on login
    legacy_hash = hashlib.sha256(f"{settings.SECRET_KEY}:LegacyPass2026!".encode()).hexdigest()

    async def _seed_and_check():
        async with AsyncSessionLocal() as session:
            u = User(
                username="legacy_tester",
                email="legacy@edugate.uz",
                full_name="Legacy Tester",
                hashed_password=legacy_hash,
                role=UserRole.SUPERADMIN,
                is_superadmin=True,
                is_active=True,
            )
            session.add(u)
            await session.commit()

    asyncio.run(_seed_and_check())
    token = login(client, "legacy_tester", "LegacyPass2026!")
    assert token

    async def _verify_upgraded():
        async with AsyncSessionLocal() as session:
            u = (await session.execute(select(User).filter(User.username == "legacy_tester"))).scalar_one()
            return u.hashed_password

    new_hash = asyncio.run(_verify_upgraded())
    assert new_hash.startswith("$2")
    assert not needs_password_rehash(new_hash)

    # Optional BOT_API_SECRET enforcement
    prev_secret = settings.BOT_API_SECRET
    settings.BOT_API_SECRET = "super_bot_secret_2026"
    try:
        assert client.get("/api/v1/parents/123/children").status_code == 403
        assert (
            client.get(
                "/api/v1/parents/123/children",
                headers={"X-Bot-Secret": "super_bot_secret_2026"},
            ).status_code
            == 200
        )
    finally:
        settings.BOT_API_SECRET = prev_secret
