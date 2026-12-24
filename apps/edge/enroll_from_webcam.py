"""
Veb-kamera (yoki RTSP kamera) orqali o'quvchi yuzini EDUGATE bazasiga ro'yxatga olish.

Misol:
    python edge_device/enroll_from_webcam.py \
        --url http://127.0.0.1:8000 \
        --token <ADMIN_YOKI_SCHOOL_ADMIN_JWT> \
        --student-id <STUDENT_UUID> \
        --source 0
"""

from __future__ import annotations

import argparse
import base64
import sys
from pathlib import Path

import requests

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from edge_device.vision_worker import ensure_models, _parse_camera_source


def main() -> None:
    parser = argparse.ArgumentParser(description="EDUGATE Webcam Face Enrollment")
    parser.add_argument("--url", default="http://127.0.0.1:8000")
    parser.add_argument("--token", required=True, help="Admin / School Admin Bearer JWT token")
    parser.add_argument("--student-id", required=True, help="O'quvchi UUID")
    parser.add_argument("--source", default="0", help="0 (veb-kamera) yoki rtsp://...")
    parser.add_argument("--samples", type=int, default=5, help="Olinadigan kadrlar soni")
    args = parser.parse_args()

    try:
        import cv2
        import numpy as np
    except ImportError as exc:
        print(f"Xatolik: {exc}. O'rnating: pip install -r edge_device/requirements.txt")
        sys.exit(1)

    yunet_path, sface_path = ensure_models()
    detector = cv2.FaceDetectorYN.create(str(yunet_path), "", (320, 320), 0.8, 0.3, 5000)
    recognizer = cv2.FaceRecognizerSF.create(str(sface_path), "")

    cap = cv2.VideoCapture(_parse_camera_source(args.source))
    if not cap.isOpened():
        print("Kamerani ochib bo'lmadi.")
        sys.exit(1)

    embeddings = []
    sample_b64 = None
    print(f"Kameraga to'g'ri qarang. {args.samples} ta kadr olish uchun 'SPACE' bosing (chiqish: 'q').")

    try:
        while len(embeddings) < args.samples:
            ret, frame = cap.read()
            if not ret:
                continue
            h, w = frame.shape[:2]
            detector.setInputSize((w, h))
            _, faces = detector.detect(frame)

            preview = frame.copy()
            largest_face = None
            if faces is not None and len(faces) > 0:
                largest_face = max(faces, key=lambda f: f[2] * f[3])
                x, y, fw, fh = map(int, largest_face[:4])
                cv2.rectangle(preview, (x, y), (x + fw, y + fh), (0, 200, 0), 2)

            cv2.putText(
                preview,
                f"Kadrlar: {len(embeddings)}/{args.samples} | SPACE=olish, Q=chiqish",
                (16, 30),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.7,
                (0, 255, 255),
                2,
            )
            cv2.imshow("EDUGATE Face Enrollment", preview)
            key = cv2.waitKey(1) & 0xFF
            if key == ord("q"):
                break
            if key == ord(" ") and largest_face is not None:
                aligned = recognizer.alignCrop(frame, largest_face)
                feat = recognizer.feature(aligned).flatten()
                norm = np.linalg.norm(feat)
                if norm > 0:
                    embeddings.append(feat / norm)
                    if sample_b64 is None:
                        ok, buf = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 85])
                        if ok:
                            sample_b64 = "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode("ascii")
                    print(f"Kadr #{len(embeddings)} olindi.")
    finally:
        cap.release()
        cv2.destroyAllWindows()

    if not embeddings:
        print("Hech qanday yuz kadri olinmadi.")
        sys.exit(1)

    mean_vec = np.mean(np.stack(embeddings, axis=0), axis=0)
    norm = np.linalg.norm(mean_vec)
    if norm > 0:
        mean_vec = mean_vec / norm

    endpoint = f"{args.url.rstrip('/')}/api/v1/students/{args.student_id}/face-encoding"
    payload = {
        "embedding": [round(float(x), 6) for x in mean_vec.tolist()],
        "model_name": "sface_onnx",
        "image_base64": sample_b64,
    }
    resp = requests.post(
        endpoint,
        json=payload,
        headers={"Authorization": f"Bearer {args.token}"},
        timeout=15,
    )
    print(f"Server javobi ({resp.status_code}): {resp.text}")


if __name__ == "__main__":
    main()
