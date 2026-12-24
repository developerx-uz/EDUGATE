import logging
from typing import Optional

from app.core.config import settings

logger = logging.getLogger("edugate.storage")

_supabase_client = None


def is_enabled() -> bool:
    return settings.supabase_storage_enabled


def _get_client():
    global _supabase_client
    if _supabase_client is not None:
        return _supabase_client
    if not is_enabled():
        raise RuntimeError("Supabase Storage sozlanmagan (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).")

    from supabase import create_client  # type: ignore

    _supabase_client = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)
    return _supabase_client


def upload_bytes(object_path: str, data: bytes, content_type: str = "application/octet-stream") -> str:
    """Upload bytes to Supabase Storage and return the public URL."""
    client = _get_client()
    bucket = client.storage.from_(settings.SUPABASE_STORAGE_BUCKET)
    bucket.upload(
        path=object_path,
        file=data,
        file_options={"content-type": content_type, "upsert": "true"},
    )
    return bucket.get_public_url(object_path)


def get_signed_url(object_path: str, expires_in: int = 3600) -> Optional[str]:
    """Generate a temporary signed URL for a private file in Supabase Storage."""
    if not is_enabled():
        return None
    client = _get_client()
    bucket = client.storage.from_(settings.SUPABASE_STORAGE_BUCKET)
    res = bucket.create_signed_url(object_path, expires_in)
    if isinstance(res, dict):
        return res.get("signedURL") or res.get("signedUrl")
    return None


def delete_file(object_path: str) -> bool:
    """Remove a file from Supabase Storage."""
    if not is_enabled():
        return False
    try:
        client = _get_client()
        client.storage.from_(settings.SUPABASE_STORAGE_BUCKET).remove([object_path])
        return True
    except Exception as exc:
        logger.warning(f"Supabase Storage delete failed ({object_path}): {exc}")
        return False
