import hashlib
import hmac
import time
from typing import Optional
from fastapi import Header, HTTPException, Request, status, Depends
from fastapi.security import OAuth2PasswordBearer
from jose import jwt, JWTError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.config import settings
from app.models.device import Device
from app.models.session import UserSession
from app.models.user import User, UserRole

oauth2_scheme = OAuth2PasswordBearer(tokenUrl=f"{settings.API_V1_STR}/auth/login", auto_error=False)


def _role_str(user: User) -> str:
    return str(user.role.value if hasattr(user.role, "value") else user.role)


async def get_current_device(
    request: Request,
    x_device_token: Optional[str] = Header(None, alias="X-Device-Token"),
    x_device_timestamp: Optional[str] = Header(None, alias="X-Device-Timestamp"),
    x_device_signature: Optional[str] = Header(None, alias="X-Device-Signature"),
    db: AsyncSession = Depends(get_db)
) -> Device:
    """Kamera yoki Turniket qurilmasini token va ixtiyoriy/majburiy HMAC-SHA256 imzo bilan tekshirish."""
    if not x_device_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="X-Device-Token sarlavhasi (header) majburiy."
        )

    result = await db.execute(
        select(Device).filter(Device.device_token == x_device_token, Device.is_active == True)
    )
    device = result.scalar_one_or_none()

    if not device:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Qurilma tokeni noto'g'ri yoki qurilma o'chirilgan."
        )

    has_hmac_headers = bool(x_device_timestamp or x_device_signature)
    if settings.REQUIRE_DEVICE_HMAC or has_hmac_headers:
        if not x_device_timestamp or not x_device_signature:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="X-Device-Timestamp va X-Device-Signature sarlavhalari majburiy.",
            )
        try:
            ts = int(x_device_timestamp)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="X-Device-Timestamp noto'g'ri formatda.",
            )
        if abs(int(time.time()) - ts) > settings.DEVICE_HMAC_MAX_SKEW_SECONDS:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="So'rov vaqt belgisi eskirgan (replay attack himoyasi).",
            )
        raw_body = await request.body()
        signed_payload = f"{x_device_timestamp}.".encode("utf-8") + raw_body
        expected_sig = hmac.new(
            x_device_token.encode("utf-8"),
            signed_payload,
            hashlib.sha256,
        ).hexdigest()
        if not hmac.compare_digest(x_device_signature.lower(), expected_sig.lower()):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Qurilma HMAC-SHA256 imzosi noto'g'ri.",
            )

    return device


async def verify_bot_or_public_access(
    x_bot_secret: Optional[str] = Header(None, alias="X-Bot-Secret"),
) -> None:
    """Validate optional shared bot secret when BOT_API_SECRET is configured."""
    configured = settings.BOT_API_SECRET
    if configured:
        if not x_bot_secret or not hmac.compare_digest(x_bot_secret, configured):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bot autentifikatsiya kaliti noto'g'ri."
            )


async def get_current_user(
    token: Optional[str] = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db)
) -> User:
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autentifikatsiya tokeni kiritilmagan."
        )
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        username: Optional[str] = payload.get("sub")
        jti: Optional[str] = payload.get("jti")
        if username is None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token noto'g'ri.")
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token yaroqsiz yoki muddati o'tgan.")

    if jti:
        sess = (await db.execute(select(UserSession).filter(UserSession.id == jti))).scalar_one_or_none()
        if not sess or sess.is_revoked:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Sessiya bekor qilingan. Iltimos, qayta kiring.",
            )

    result = await db.execute(select(User).filter(User.username == username, User.is_active == True))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Foydalanuvchi topilmadi.")
    return user


async def get_current_user_optional(
    token: Optional[str] = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db)
) -> Optional[User]:
    if not token:
        return None
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        username: Optional[str] = payload.get("sub")
        if not username:
            return None
    except JWTError:
        return None

    result = await db.execute(select(User).filter(User.username == username, User.is_active == True))
    return result.scalar_one_or_none()


async def get_current_superadmin(
    current_user: User = Depends(get_current_user)
) -> User:
    if _role_str(current_user) != UserRole.SUPERADMIN.value and not current_user.is_superadmin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Ushbu amalni bajarish uchun Superadmin (Server & Tizim ma'muri) huquqi talab qilinadi."
        )
    return current_user


async def require_superadmin(
    current_user: User = Depends(get_current_user)
) -> User:
    return await get_current_superadmin(current_user)


async def require_not_read_only(
    current_user: User = Depends(get_current_user)
) -> User:
    if _role_str(current_user) == UserRole.MINISTRY_VIEWER.value:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Xalq Ta'limi portali faqat monitoring (ko'rish) uchun mo'ljallangan. Ma'lumotlarni o'chirish yoki tahrirlash huquqi mavjud emas."
        )
    return current_user


async def require_school_admin(
    current_user: User = Depends(get_current_user)
) -> User:
    """Faqat maktab ma'muri o'quvchi, o'qituvchi va sababli arizalarni tahrirlay oladi (minimal ruxsat qoidasi)."""
    if _role_str(current_user) != UserRole.SCHOOL_ADMIN.value or not current_user.school_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="O'quvchi, o'qituvchi va davomat arizalarini faqat tegishli maktab ma'muriyati (/school) tahrirlashi mumkin."
        )
    return current_user
