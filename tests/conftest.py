import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Point tests to an isolated temporary SQLite database before importing app modules
TEST_DB_PATH = Path(__file__).parent / "_test_edugate.db"
os.environ["USE_SQLITE"] = "True"
os.environ["SQLITE_DB_PATH"] = str(TEST_DB_PATH)
os.environ["DEBUG"] = "False"
os.environ["SECRET_KEY"] = "test-secret-key-edugate-2026-verified"

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR / "apps" / "api"))
sys.path.insert(0, str(ROOT_DIR))

from app.main import app  # noqa: E402
from app.core.redis import debounce_manager  # noqa: E402
from app.services import image_utils  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def cleanup_test_db(tmp_path_factory):
    upload_tmp = tmp_path_factory.mktemp("edugate_static")
    image_utils.STATIC_DIR = str(upload_tmp)
    if TEST_DB_PATH.exists():
        TEST_DB_PATH.unlink()
    yield
    if TEST_DB_PATH.exists():
        try:
            TEST_DB_PATH.unlink()
        except OSError:
            pass


@pytest.fixture()
def client():
    debounce_manager.fallback._cache.clear()
    with TestClient(app) as c:
        yield c


def login(client: TestClient, username: str, password: str) -> str:
    res = client.post(
        "/api/v1/auth/login-json",
        json={"username": username, "password": password},
    )
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def auth_header(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}
