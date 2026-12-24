from datetime import datetime
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.core.config import get_local_now
from conftest import auth_header, login
from apps.edge.camera_client import EdugateEdgeClient


def test_edge_client_offline_buffer_and_flush(tmp_path):
    buf_db = tmp_path / "edge_buf.db"
    edge = EdugateEdgeClient(
        core_api_url="http://127.0.0.1:9999",
        device_token="tok_123",
        buffer_db_path=str(buf_db),
    )

    import requests as req_lib

    with patch("apps.edge.camera_client.requests.post", side_effect=req_lib.ConnectionError("offline")):
        ok = edge.send_detection(student_code="SCH01-001", event_type="ENTRY")
        assert ok is False
        assert edge.pending_offline_count() == 1

    class FakeResp:
        status_code = 200

        def json(self):
            return {"message": "OK"}

    with patch("apps.edge.camera_client.requests.post", return_value=FakeResp()):
        flushed = edge.flush_offline_buffer()
        assert flushed == 1
        assert edge.pending_offline_count() == 0


def test_daily_gate_mode_face_enrollment_and_gallery(client: TestClient):
    admin_token = login(client, "admin", "Daminol007$")

    school_res = client.post(
        "/api/v1/schools/",
        headers=auth_header(admin_token),
        json={
            "name": "77-Gate Maktabi",
            "code": "SCH777",
            "address": "Toshkent",
            "phone": "+998712000777",
            "admin_username": "maktab_777",
            "admin_password": "School777Pass!",
        },
    )
    assert school_res.status_code == 201, school_res.text
    school_id = school_res.json()["id"]
    school_token = login(client, "maktab_777", "School777Pass!")

    # Two students: st_a comes and leaves, st_b stays absent
    st_a = client.post(
        "/api/v1/students/",
        headers=auth_header(school_token),
        json={
            "first_name": "Aziz",
            "last_name": "Sobirov",
            "student_code": "S777-001",
            "class_name": "7-A",
            "gender": "M",
        },
    )
    assert st_a.status_code == 201, st_a.text
    st_a_id = st_a.json()["id"]

    st_b = client.post(
        "/api/v1/students/",
        headers=auth_header(school_token),
        json={
            "first_name": "Dilnoza",
            "last_name": "Toshmatova",
            "student_code": "S777-002",
            "class_name": "7-A",
            "gender": "F",
        },
    )
    assert st_b.status_code == 201, st_b.text

    # Gate device (BIDIRECTIONAL)
    dev_res = client.post(
        "/api/v1/devices/",
        headers=auth_header(school_token),
        json={
            "name": "Asosiy Darvoza Kamera",
            "device_type": "AI_CAMERA",
            "direction": "BIDIRECTIONAL",
        },
    )
    assert dev_res.status_code == 201, dev_res.text
    dev_token = dev_res.json()["device_token"]

    # Enroll 128-d face embedding for st_a
    vec = [round(0.01 * (i + 1), 6) for i in range(128)]
    enroll_res = client.post(
        f"/api/v1/students/{st_a_id}/face-encoding",
        headers=auth_header(school_token),
        json={"embedding": vec, "model_name": "sface_onnx"},
    )
    assert enroll_res.status_code == 200, enroll_res.text
    assert enroll_res.json()["dim"] == 128

    # Edge device fetches face gallery for its own school
    gal_res = client.get("/api/v1/devices/face-gallery", headers={"X-Device-Token": dev_token})
    assert gal_res.status_code == 200, gal_res.text
    assert gal_res.json()["count"] == 1
    assert gal_res.json()["students"][0]["student_code"] == "S777-001"

    # Single gate auto_direction: 1st = ENTRY, early repeat = IGNORED, later = EXIT, 4th = IGNORED
    day = get_local_now().date()
    t1 = datetime.combine(day, datetime.strptime("07:55:00", "%H:%M:%S").time())
    t2 = datetime.combine(day, datetime.strptime("08:10:00", "%H:%M:%S").time())
    t3 = datetime.combine(day, datetime.strptime("14:15:00", "%H:%M:%S").time())
    t4 = datetime.combine(day, datetime.strptime("15:00:00", "%H:%M:%S").time())

    r1 = client.post(
        "/api/v1/attendance/event",
        headers={"X-Device-Token": dev_token},
        json={"student_code": "S777-001", "auto_direction": True, "event_time": t1.isoformat(), "confidence": 0.91},
    )
    assert r1.status_code == 200 and r1.json()["status"] == "SUCCESS"
    assert r1.json()["event_type"] == "ENTRY"
    assert r1.json()["attendance_status"] == "ON_TIME"

    r2 = client.post(
        "/api/v1/attendance/event",
        headers={"X-Device-Token": dev_token},
        json={"student_code": "S777-001", "auto_direction": True, "event_time": t2.isoformat()},
    )
    assert r2.status_code == 200 and r2.json()["status"] == "IGNORED_ALREADY_RECORDED"

    r3 = client.post(
        "/api/v1/attendance/event",
        headers={"X-Device-Token": dev_token},
        json={"student_code": "S777-001", "auto_direction": True, "event_time": t3.isoformat()},
    )
    assert r3.status_code == 200 and r3.json()["status"] == "SUCCESS"
    assert r3.json()["event_type"] == "EXIT"
    assert r3.json()["attendance_status"] == "ON_TIME"

    r4 = client.post(
        "/api/v1/attendance/event",
        headers={"X-Device-Token": dev_token},
        json={"student_code": "S777-001", "auto_direction": True, "event_time": t4.isoformat()},
    )
    assert r4.status_code == 200 and r4.json()["status"] == "IGNORED_ALREADY_RECORDED"

    # Daily summary reports 1 present, 1 exited, 1 absent
    sum_res = client.get(
        f"/api/v1/attendance/daily-summary?date={day.isoformat()}&school_id={school_id}",
        headers=auth_header(school_token),
    )
    assert sum_res.status_code == 200, sum_res.text
    summary = sum_res.json()
    assert summary["total_students"] == 2
    assert summary["present_count"] == 1
    assert summary["exited_count"] == 1
    assert summary["absent_count"] == 1
    assert summary["attendance_rate"] == 50.0

    # Delete face encoding removes student from gallery
    del_res = client.delete(
        f"/api/v1/students/{st_a_id}/face-encoding",
        headers=auth_header(school_token),
    )
    assert del_res.status_code == 200
    gal_after = client.get("/api/v1/devices/face-gallery", headers={"X-Device-Token": dev_token})
    assert gal_after.json()["count"] == 0


def test_ota_heartbeat_manifest_and_safe_apply_rollback(client: TestClient, tmp_path):
    import hashlib
    import zipfile
    from app.core.config import settings
    from apps.edge.ota_updater import apply_ota_update, get_current_version, rollback_last_update

    admin_token = login(client, "admin", "Daminol007$")
    s_res = client.post(
        "/api/v1/schools/",
        headers=auth_header(admin_token),
        json={
            "name": "OTA Test Maktab",
            "code": "SCHOTA",
            "admin_username": "maktab_ota",
            "admin_password": "SchoolOtaPass!",
        },
    )
    assert s_res.status_code == 201
    school_token = login(client, "maktab_ota", "SchoolOtaPass!")
    d_res = client.post(
        "/api/v1/devices/",
        headers=auth_header(school_token),
        json={"name": "OTA Kamera", "device_type": "AI_CAMERA", "direction": "BIDIRECTIONAL"},
    )
    assert d_res.status_code == 201
    dev_token = d_res.json()["device_token"]

    prev = (settings.EDGE_LATEST_VERSION, settings.EDGE_UPDATE_URL, settings.EDGE_UPDATE_SHA256)
    settings.EDGE_LATEST_VERSION = "1.2.0"
    settings.EDGE_UPDATE_URL = "https://example.com/edge-1.2.0.zip"
    settings.EDGE_UPDATE_SHA256 = "abc123"
    try:
        hb_old = client.post(
            "/api/v1/devices/heartbeat",
            headers={"X-Device-Token": dev_token},
            json={"edge_version": "1.0.0"},
        )
        assert hb_old.status_code == 200
        assert hb_old.json()["ota"]["update_required"] is True
        assert hb_old.json()["ota"]["latest_version"] == "1.2.0"

        hb_new = client.post(
            "/api/v1/devices/heartbeat",
            headers={"X-Device-Token": dev_token},
            json={"edge_version": "1.2.0"},
        )
        assert hb_new.status_code == 200
        assert hb_new.json()["ota"]["update_required"] is False
    finally:
        settings.EDGE_LATEST_VERSION, settings.EDGE_UPDATE_URL, settings.EDGE_UPDATE_SHA256 = prev

    # Local apply + protected .env preservation + bad SHA rejection + rollback
    app_dir = tmp_path / "edge_app"
    app_dir.mkdir()
    (app_dir / "VERSION").write_text("1.0.0\n", encoding="utf-8")
    (app_dir / "worker.py").write_text("# v1\n", encoding="utf-8")
    (app_dir / ".env").write_text("EDUGATE_DEVICE_TOKEN=keep_me\n", encoding="utf-8")

    zip_path = tmp_path / "rel.zip"
    with zipfile.ZipFile(zip_path, "w") as zf:
        zf.writestr("worker.py", "# v2\n")
        zf.writestr(".env", "SHOULD_NOT_OVERWRITE\n")
    zip_bytes = zip_path.read_bytes()
    good_sha = hashlib.sha256(zip_bytes).hexdigest()

    class FakeStreamResp:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def raise_for_status(self):
            return None

        def iter_content(self, chunk_size=65536):
            yield zip_bytes

    with patch("apps.edge.ota_updater.requests.get", return_value=FakeStreamResp()):
        # Bad checksum rejected
        assert apply_ota_update("https://example.com/rel.zip", "deadbeef", "1.2.0", app_dir=app_dir) is False
        assert get_current_version(app_dir) == "1.0.0"

        # Valid checksum updates code but keeps .env intact
        assert apply_ota_update("https://example.com/rel.zip", good_sha, "1.2.0", app_dir=app_dir) is True
        assert get_current_version(app_dir) == "1.2.0"
        assert (app_dir / "worker.py").read_text(encoding="utf-8") == "# v2\n"
        assert "keep_me" in (app_dir / ".env").read_text(encoding="utf-8")

    # Rollback restores v1 cleanly
    assert rollback_last_update(app_dir) is True
    assert get_current_version(app_dir) == "1.0.0"
    assert (app_dir / "worker.py").read_text(encoding="utf-8") == "# v1\n"


def test_device_24h_logs_endpoint(client: TestClient):
    from datetime import timedelta

    admin_token = login(client, "admin", "Daminol007$")
    s_res = client.post(
        "/api/v1/schools/",
        headers=auth_header(admin_token),
        json={
            "name": "24h Test Maktab",
            "code": "SCH24H",
            "admin_username": "maktab_24h",
            "admin_password": "School24hPass!",
        },
    )
    assert s_res.status_code == 201
    school_token = login(client, "maktab_24h", "School24hPass!")

    st_res = client.post(
        "/api/v1/students/",
        headers=auth_header(school_token),
        json={
            "first_name": "Sardor",
            "last_name": "Karimov",
            "student_code": "S24H-001",
            "class_name": "8-B",
            "gender": "M",
        },
    )
    assert st_res.status_code == 201

    st2_res = client.post(
        "/api/v1/students/",
        headers=auth_header(school_token),
        json={
            "first_name": "Madina",
            "last_name": "Saidova",
            "student_code": "S24H-002",
            "class_name": "8-B",
            "gender": "F",
        },
    )
    assert st2_res.status_code == 201

    d_res = client.post(
        "/api/v1/devices/",
        headers=auth_header(school_token),
        json={"name": "24h Darvoza Kamera", "device_type": "AI_CAMERA", "direction": "BIDIRECTIONAL"},
    )
    assert d_res.status_code == 201
    dev_id = d_res.json()["id"]
    dev_token = d_res.json()["device_token"]

    now = get_local_now()
    recent_time = (now - timedelta(hours=2)).isoformat()
    old_time = (now - timedelta(hours=30)).isoformat()

    # Recent event (inside 24h)
    r_recent = client.post(
        "/api/v1/attendance/event",
        headers={"X-Device-Token": dev_token},
        json={"student_code": "S24H-001", "event_type": "ENTRY", "event_time": recent_time, "confidence": 0.94},
    )
    assert r_recent.status_code == 200 and r_recent.json()["status"] == "SUCCESS"

    # Older event (outside 24h)
    r_old = client.post(
        "/api/v1/attendance/event",
        headers={"X-Device-Token": dev_token},
        json={"student_code": "S24H-002", "event_type": "ENTRY", "event_time": old_time, "confidence": 0.92},
    )
    assert r_old.status_code == 200 and r_old.json()["status"] == "SUCCESS"

    logs_24h = client.get(f"/api/v1/devices/{dev_id}/logs?hours=24", headers=auth_header(school_token))
    assert logs_24h.status_code == 200, logs_24h.text
    body = logs_24h.json()
    assert body["summary"]["total_events"] == 1
    assert body["summary"]["entries"] == 1
    assert body["summary"]["unique_students"] == 1
    assert len(body["logs"]) == 1
    assert body["logs"][0]["student_code"] == "S24H-001"

    logs_48h = client.get(f"/api/v1/devices/{dev_id}/logs?hours=48", headers=auth_header(school_token))
    assert logs_48h.status_code == 200
    assert logs_48h.json()["summary"]["total_events"] == 2
    assert logs_48h.json()["summary"]["unique_students"] == 2


def test_device_hmac_signing_and_replay_protection(client: TestClient):
    import hashlib
    import hmac
    import json
    import time
    from app.core.config import settings

    admin_token = login(client, "admin", "Daminol007$")
    s_res = client.post(
        "/api/v1/schools/",
        headers=auth_header(admin_token),
        json={
            "name": "HMAC Test Maktab",
            "code": "SCHHMAC",
            "admin_username": "maktab_hmac",
            "admin_password": "SchoolHmacPass!",
        },
    )
    assert s_res.status_code == 201
    school_token = login(client, "maktab_hmac", "SchoolHmacPass!")
    d_res = client.post(
        "/api/v1/devices/",
        headers=auth_header(school_token),
        json={"name": "HMAC Kamera", "device_type": "AI_CAMERA", "direction": "BIDIRECTIONAL"},
    )
    assert d_res.status_code == 201
    dev_token = d_res.json()["device_token"]

    body = json.dumps({"edge_version": "1.0.0"}).encode("utf-8")
    now_ts = str(int(time.time()))
    good_sig = hmac.new(dev_token.encode(), f"{now_ts}.".encode() + body, hashlib.sha256).hexdigest()

    # Valid signature succeeds
    r_ok = client.post(
        "/api/v1/devices/heartbeat",
        content=body,
        headers={
            "Content-Type": "application/json",
            "X-Device-Token": dev_token,
            "X-Device-Timestamp": now_ts,
            "X-Device-Signature": good_sig,
        },
    )
    assert r_ok.status_code == 200

    # Tampered signature rejected
    r_bad = client.post(
        "/api/v1/devices/heartbeat",
        content=body,
        headers={
            "Content-Type": "application/json",
            "X-Device-Token": dev_token,
            "X-Device-Timestamp": now_ts,
            "X-Device-Signature": "0" * 64,
        },
    )
    assert r_bad.status_code == 401

    # Stale timestamp rejected (replay protection)
    old_ts = str(int(time.time()) - 900)
    old_sig = hmac.new(dev_token.encode(), f"{old_ts}.".encode() + body, hashlib.sha256).hexdigest()
    r_stale = client.post(
        "/api/v1/devices/heartbeat",
        content=body,
        headers={
            "Content-Type": "application/json",
            "X-Device-Token": dev_token,
            "X-Device-Timestamp": old_ts,
            "X-Device-Signature": old_sig,
        },
    )
    assert r_stale.status_code == 401

    # Mandatory mode rejects unsigned requests
    prev = settings.REQUIRE_DEVICE_HMAC
    settings.REQUIRE_DEVICE_HMAC = True
    try:
        r_unsigned = client.post(
            "/api/v1/devices/heartbeat",
            content=body,
            headers={"Content-Type": "application/json", "X-Device-Token": dev_token},
        )
        assert r_unsigned.status_code == 401
    finally:
        settings.REQUIRE_DEVICE_HMAC = prev
