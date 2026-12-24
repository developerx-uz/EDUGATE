"""
EDUGATE Edge Avtomatik OTA (Over-The-Air) Yangilovchi
-----------------------------------------------------
Hech qanday tugma bosmasdan, heartbeat javobidagi versiya va SHA-256 hash
orqali edge kodini xavfsiz yuklab oladi, tekshiradi, zaxira nusxa (backup)
oladi, yangilaydi va xato bo'lsa eski versiyaga avtomatik qaytaradi (rollback).
"""

from __future__ import annotations

import hashlib
import logging
import os
import shutil
import sys
import tempfile
import zipfile
from pathlib import Path
from typing import Optional

import requests

logger = logging.getLogger("EdgeOTA")

APP_DIR = Path(__file__).resolve().parent
VERSION_FILE = APP_DIR / "VERSION"
BACKUP_DIR = APP_DIR / ".ota_backup"

# Bu fayl va papkalar yangilanish paytida hech qachon ustiga yozilmaydi
PROTECTED_NAMES = {
    ".env",
    ".ota_backup",
    "models",
    "face_gallery_cache.json",
    "edge_offline_buffer.db",
    "__pycache__",
}


def get_current_version(app_dir: Path = APP_DIR) -> str:
    vfile = app_dir / "VERSION"
    if vfile.exists():
        return vfile.read_text(encoding="utf-8").strip() or "0.0.0"
    return "0.0.0"


def compute_sha256(file_path: Path) -> str:
    digest = hashlib.sha256()
    with open(file_path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest().lower()


def verify_sha256(file_path: Path, expected_sha256: str) -> bool:
    return compute_sha256(file_path) == expected_sha256.strip().lower()


def _is_protected(rel_path: Path) -> bool:
    parts = set(rel_path.parts)
    if parts & PROTECTED_NAMES:
        return True
    if rel_path.suffix == ".db":
        return True
    return False


def _backup_current(app_dir: Path, backup_dir: Path) -> None:
    if backup_dir.exists():
        shutil.rmtree(backup_dir)
    backup_dir.mkdir(parents=True, exist_ok=True)
    for item in app_dir.iterdir():
        if item.name in PROTECTED_NAMES or item.suffix == ".db":
            continue
        dst = backup_dir / item.name
        if item.is_file():
            shutil.copy2(item, dst)
        elif item.is_dir():
            shutil.copytree(item, dst)


def rollback_last_update(app_dir: Path = APP_DIR) -> bool:
    """Oldingi ishlayotgan versiyani .ota_backup/ dan qayta tiklaydi."""
    backup_dir = app_dir / ".ota_backup"
    if not backup_dir.exists():
        logger.warning("Rollback uchun zaxira nusxa topilmadi.")
        return False
    for item in backup_dir.iterdir():
        dst = app_dir / item.name
        if item.is_file():
            shutil.copy2(item, dst)
        elif item.is_dir():
            if dst.exists():
                shutil.rmtree(dst)
            shutil.copytree(item, dst)
    logger.warning("Edge qurilma oldingi ishlayotgan versiyaga qaytarildi (rollback).")
    return True


def apply_ota_update(
    download_url: str,
    expected_sha256: str,
    target_version: str,
    app_dir: Path = APP_DIR,
    timeout: int = 30,
) -> bool:
    """ZIP paketni yuklab, SHA-256 tekshirib, xavfsiz yangilaydi."""
    if not download_url or not expected_sha256:
        return False

    backup_dir = app_dir / ".ota_backup"
    with tempfile.TemporaryDirectory(prefix="edugate_ota_") as tmp:
        tmp_dir = Path(tmp)
        zip_path = tmp_dir / "release.zip"
        extract_dir = tmp_dir / "extracted"

        logger.info("OTA yangilanish yuklab olinmoqda: v%s", target_version)
        try:
            with requests.get(download_url, stream=True, timeout=timeout) as resp:
                resp.raise_for_status()
                with open(zip_path, "wb") as f:
                    for chunk in resp.iter_content(chunk_size=65536):
                        if chunk:
                            f.write(chunk)
        except Exception as exc:
            logger.error("OTA paketini yuklab bo'lmadi: %s", exc)
            return False

        if not verify_sha256(zip_path, expected_sha256):
            logger.error("OTA SHA-256 tekshiruvi muvaffaqiyatsiz! Yangilash bekor qilindi.")
            return False

        try:
            extract_dir.mkdir(parents=True, exist_ok=True)
            with zipfile.ZipFile(zip_path, "r") as zf:
                for member in zf.namelist():
                    member_path = (extract_dir / member).resolve()
                    if not str(member_path).startswith(str(extract_dir.resolve())):
                        raise ValueError(f"Xavfli ZIP yo'li: {member}")
                zf.extractall(extract_dir)
        except Exception as exc:
            logger.error("OTA ZIP ochishda xatolik: %s", exc)
            return False

        # Zaxira nusxa olib, fayllarni yangilaymiz
        _backup_current(app_dir, backup_dir)
        try:
            for src in extract_dir.rglob("*"):
                if not src.is_file():
                    continue
                rel = src.relative_to(extract_dir)
                if _is_protected(rel):
                    continue
                dst = app_dir / rel
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src, dst)
            (app_dir / "VERSION").write_text(target_version.strip() + "\n", encoding="utf-8")
            logger.info("OTA yangilanish muvaffaqiyatli qo'llandi: v%s", target_version)
            return True
        except Exception as exc:
            logger.error("OTA yangilashda xatolik (%s). Rollback qilinmoqda...", exc)
            rollback_last_update(app_dir)
            return False


def restart_process() -> None:
    """Joriy Python jarayonini yangi kod bilan avtomatik qayta ishga tushiradi."""
    logger.info("Yangi versiya bilan qayta ishga tushirilmoqda...")
    os.execv(sys.executable, [sys.executable, *sys.argv])
