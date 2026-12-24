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
