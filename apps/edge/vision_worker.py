"""
EDUGATE Real Edge Vision Worker (OpenCV YuNet + SFace ONNX)
-----------------------------------------------------------
Hozir: noutbuk/kompyuter veb-kamerasi (CAMERA_SOURCE=0)
Kelajak: maktab darvozasi IP-kamerasi (CAMERA_SOURCE=rtsp://user:pass@ip:554/stream)

Ishga tushirish:
    python apps/edge/vision_worker.py
"""

from __future__ import annotations

import base64
import json
import logging
import os
import sys
import time
import urllib.request
from pathlib import Path
from typing import Optional

ROOT_DIR = Path(__file__).resolve().parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from camera_client import EdugateEdgeClient
from ota_updater import apply_ota_update, get_current_version, restart_process

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("EdgeVisionWorker")

MODELS_DIR = Path(__file__).resolve().parent / "models"
GALLERY_CACHE_PATH = Path(__file__).resolve().parent / "face_gallery_cache.json"

YUNET_MODEL_NAME = "face_detection_yunet_2023mar.onnx"
SFACE_MODEL_NAME = "face_recognition_sface_2021dec.onnx"

YUNET_URL = (
    "https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/"
    "face_detection_yunet_2023mar.onnx"
)
SFACE_URL = (
    "https://github.com/opencv/opencv_zoo/raw/main/models/face_recognition_sface/"
    "face_recognition_sface_2021dec.onnx"
)


def _load_env_file() -> None:
    env_path = Path(__file__).resolve().parent / ".env"
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        os.environ.setdefault(key.strip(), val.strip())


def ensure_models() -> tuple[Path, Path]:
    """OpenCV YuNet va SFace ONNX modellarini lokal models/ papkasida tekshiradi/yuklab oladi."""
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    yunet_path = MODELS_DIR / YUNET_MODEL_NAME
    sface_path = MODELS_DIR / SFACE_MODEL_NAME

    for target, url in ((yunet_path, YUNET_URL), (sface_path, SFACE_URL)):
        if target.exists() and target.stat().st_size > 100_000:
            continue
        logger.info("Model yuklab olinmoqda: %s", target.name)
        urllib.request.urlretrieve(url, str(target))
        logger.info("Model tayyor: %s (%.1f MB)", target.name, target.stat().st_size / (1024 * 1024))

    return yunet_path, sface_path


def _parse_camera_source(raw: str) -> int | str:
    raw = (raw or "0").strip()
    if raw.isdigit():
        return int(raw)
    return raw


def _encode_snapshot_base64(frame, cv2, max_width: int = 480) -> str:
    h, w = frame.shape[:2]
    if w > max_width:
        scale = max_width / float(w)
        frame = cv2.resize(frame, (max_width, int(h * scale)))
    ok, buf = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 80])
    if not ok:
        return ""
    return "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode("ascii")


def _cosine_similarity(a, b, np) -> float:
    denom = float(np.linalg.norm(a) * np.linalg.norm(b))
    if denom == 0.0:
        return 0.0
    return float(np.dot(a, b) / denom)


class FaceGallery:
    def __init__(self, cache_path: Path = GALLERY_CACHE_PATH):
        self.cache_path = cache_path
        self.entries: list[dict] = []

    def load_cache(self, np) -> int:
        if not self.cache_path.exists():
            return 0
        try:
            data = json.loads(self.cache_path.read_text(encoding="utf-8"))
            self._set_entries(data.get("students", []), np)
            logger.info("Lokal keshdan %d ta o'quvchi yuz vektori yuklandi.", len(self.entries))
            return len(self.entries)
        except Exception as exc:
            logger.warning("Galereya keshini o'qishda xatolik: %s", exc)
            return 0

    def sync_from_server(self, client: EdugateEdgeClient, np) -> bool:
        data = client.fetch_face_gallery()
        if not data:
            return False
        self._set_entries(data.get("students", []), np)
        self.cache_path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        logger.info("Serverdan galereya yangilandi: %d ta o'quvchi.", len(self.entries))
        return True

    def _set_entries(self, raw_students: list[dict], np) -> None:
        parsed = []
        for item in raw_students:
            vec = item.get("vector")
            code = item.get("student_code")
            if not code or not isinstance(vec, list) or len(vec) < 32:
                continue
            arr = np.asarray(vec, dtype=np.float32)
            norm = np.linalg.norm(arr)
            if norm > 0:
                arr = arr / norm
            parsed.append(
                {
                    "student_id": item.get("student_id"),
                    "student_code": code,
                    "full_name": item.get("full_name", code),
                    "class_name": item.get("class_name", ""),
                    "vector": arr,
                }
            )
        self.entries = parsed

    def match(self, query_vec, threshold: float, np) -> Optional[tuple[dict, float]]:
        best_entry = None
        best_score = -1.0
        q = np.asarray(query_vec, dtype=np.float32).flatten()
        q_norm = np.linalg.norm(q)
        if q_norm > 0:
            q = q / q_norm
        for entry in self.entries:
            score = _cosine_similarity(q, entry["vector"], np)
            if score > best_score:
                best_score = score
                best_entry = entry
        if best_entry is not None and best_score >= threshold:
            return best_entry, best_score
        return None


def main() -> None:
    _load_env_file()

    try:
        import cv2
        import numpy as np
    except ImportError as exc:
        logger.error(
            "Kerakli kutubxonalar topilmadi (%s). O'rnating: "
            "pip install -r edge_device/requirements.txt",
            exc,
        )
        sys.exit(1)

    source = _parse_camera_source(os.getenv("CAMERA_SOURCE", "0"))
    api_url = os.getenv("EDUGATE_API_URL", "http://127.0.0.1:8000")
    device_token = os.getenv("EDUGATE_DEVICE_TOKEN", "")
    if not device_token:
        logger.error("EDUGATE_DEVICE_TOKEN ko'rsatilmagan (.env faylini tekshiring).")
        sys.exit(1)

    threshold = float(os.getenv("SFACE_COSINE_THRESHOLD", "0.42"))
    every_n = max(1, int(os.getenv("PROCESS_EVERY_N_FRAMES", "4")))
    motion_enabled = os.getenv("MOTION_TRIGGER_ENABLED", "true").lower() in ("1", "true", "yes", "on")
    motion_min_ratio = float(os.getenv("MOTION_MIN_RATIO", "0.012"))
    motion_wake_sec = max(1.0, float(os.getenv("MOTION_WAKE_SECONDS", "4.0")))
    cooldown_sec = max(3, int(os.getenv("LOCAL_COOLDOWN_SECONDS", "20")))
    gallery_sync_sec = max(30, int(os.getenv("GALLERY_SYNC_SECONDS", "300")))
    heartbeat_sec = max(15, int(os.getenv("HEARTBEAT_SECONDS", "60")))
    show_preview = os.getenv("SHOW_PREVIEW", "true").lower() in ("1", "true", "yes", "on")
    send_snapshot = os.getenv("SEND_SNAPSHOT", "true").lower() in ("1", "true", "yes", "on")
    auto_direction = os.getenv("AUTO_DIRECTION", "true").lower() in ("1", "true", "yes", "on")
    online_only = os.getenv("ONLINE_ONLY", "true").lower() in ("1", "true", "yes", "on")
    auto_ota_enabled = os.getenv("AUTO_OTA_ENABLED", "true").lower() in ("1", "true", "yes", "on")
    edge_version = get_current_version()

    yunet_path, sface_path = ensure_models()
    detector = cv2.FaceDetectorYN.create(str(yunet_path), "", (320, 320), 0.75, 0.3, 5000)
    recognizer = cv2.FaceRecognizerSF.create(str(sface_path), "")

    client = EdugateEdgeClient(core_api_url=api_url, device_token=device_token)
    gallery = FaceGallery()
    server_online = gallery.sync_from_server(client, np)
    if not server_online and not online_only:
        gallery.load_cache(np)

    logger.info("Kamera ochilmoqda: %s (v%s, ONLINE_ONLY=%s, AUTO_OTA=%s)", source, edge_version, online_only, auto_ota_enabled)
    cap = cv2.VideoCapture(source)
    if not cap.isOpened():
        logger.error("Kamerani ochib bo'lmadi: %s", source)
        sys.exit(1)

    last_heartbeat = 0.0
    last_gallery_sync = time.time()
    last_sent_by_student: dict[str, float] = {}
    frame_idx = 0
    last_overlays: list[tuple[int, int, int, int, str, tuple[int, int, int]]] = []
    prev_gray = None
    ai_awake_until = 0.0

    logger.info("EDUGATE Vision Worker ishga tushdi. Chiqish uchun 'q' bosing.")
    try:
        while True:
            now = time.time()
            if now - last_heartbeat >= heartbeat_sec:
                server_online = client.send_heartbeat(edge_version=edge_version)
                if server_online:
                    if not online_only:
                        client.flush_offline_buffer()
                    ota = client.last_ota_info or {}
                    if (
                        auto_ota_enabled
                        and ota.get("update_required")
                        and ota.get("download_url")
                        and ota.get("sha256")
                        and ota.get("latest_version")
                    ):
                        updated = apply_ota_update(
                            download_url=ota["download_url"],
                            expected_sha256=ota["sha256"],
                            target_version=ota["latest_version"],
                        )
                        if updated:
                            cap.release()
                            if show_preview:
                                cv2.destroyAllWindows()
                            restart_process()
                elif online_only:
                    logger.warning("Server bilan aloqa yo'q — ONLINE_ONLY rejimida Face ID pauzada.")
                last_heartbeat = now

            if now - last_gallery_sync >= gallery_sync_sec:
                if gallery.sync_from_server(client, np):
                    server_online = True
                last_gallery_sync = now

            ret, frame = cap.read()
            if not ret:
                logger.warning("Kadr o'qilmadi. Qayta ulanish kutilmoqda...")
                time.sleep(1.0)
                if isinstance(source, str):
                    cap.release()
                    cap = cv2.VideoCapture(source)
                continue

            frame_idx += 1
            should_run_ai = (not online_only) or server_online
            if should_run_ai and motion_enabled:
                small = cv2.resize(frame, (320, 180))
                gray = cv2.GaussianBlur(cv2.cvtColor(small, cv2.COLOR_BGR2GRAY), (15, 15), 0)
                if prev_gray is not None:
                    diff = cv2.absdiff(prev_gray, gray)
                    _, thresh = cv2.threshold(diff, 22, 255, cv2.THRESH_BINARY)
                    changed_ratio = float(cv2.countNonZero(thresh)) / float(thresh.size)
                    if changed_ratio >= motion_min_ratio:
                        ai_awake_until = now + motion_wake_sec
                prev_gray = gray
                should_run_ai = now <= ai_awake_until

            if should_run_ai and frame_idx % every_n == 0:
                h, w = frame.shape[:2]
                detector.setInputSize((w, h))
                _, faces = detector.detect(frame)
                new_overlays = []

                if faces is not None:
                    for face in faces:
                        x, y, fw, fh = map(int, face[:4])
                        aligned = recognizer.alignCrop(frame, face)
                        feature = recognizer.feature(aligned)
                        matched = gallery.match(feature, threshold, np)

                        if matched:
                            student, score = matched
                            code = student["student_code"]
                            label = f"{student['full_name']} ({score:.2f})"
                            color = (0, 200, 0)
                            if now - last_sent_by_student.get(code, 0.0) >= cooldown_sec:
                                snap = _encode_snapshot_base64(frame, cv2) if send_snapshot else None
                                client.send_detection(
                                    student_code=code,
                                    confidence=min(1.0, max(0.0, score)),
                                    auto_direction=auto_direction,
                                    snapshot_base64=snap,
                                )
                                last_sent_by_student[code] = now
                        else:
                            label = "Noma'lum"
                            color = (0, 120, 255)
                        new_overlays.append((x, y, fw, fh, label, color))
                last_overlays = new_overlays
            elif not should_run_ai:
                last_overlays = []

            if show_preview:
                if online_only and not server_online:
                    cv2.putText(frame, "SERVER BILAN ALOQA YO'Q (PAUZA)", (14, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (0, 60, 255), 2)
                elif motion_enabled:
                    state_txt = "AI: FAOL" if should_run_ai else "AI: KUTISH (harakat kutilmoqda)"
                    state_col = (0, 220, 100) if should_run_ai else (160, 160, 170)
                    cv2.putText(frame, state_txt, (14, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.6, state_col, 2)
                for x, y, fw, fh, label, color in last_overlays:
                    cv2.rectangle(frame, (x, y), (x + fw, y + fh), color, 2)
                    cv2.putText(
                        frame,
                        label,
                        (x, max(20, y - 8)),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.6,
                        color,
                        2,
                    )
                cv2.imshow("EDUGATE Gate Camera", frame)
                if (cv2.waitKey(1) & 0xFF) == ord("q"):
                    break
    finally:
        cap.release()
        if show_preview:
            cv2.destroyAllWindows()
        logger.info("EDUGATE Vision Worker to'xtatildi.")


if __name__ == "__main__":
    main()
