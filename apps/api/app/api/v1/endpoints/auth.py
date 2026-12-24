import time
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from jose import jwt, JWTError
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings, get_local_now
from app.core.database import get_db
from app.core.security import (
    verify_password,
    create_access_token,
    get_password_hash,
    needs_password_rehash,
)
from app.models.session import UserSession
from app.models.user import User
from app.models.school import School
from app.models.teacher import Teacher
from app.schemas.user import Token, UserOut, LoginRequest, ProfileUpdateRequest, PasswordChangeRequest
from app.api.deps import get_current_user, oauth2_scheme
from app.services.audit_service import record_audit, get_role_str

router = APIRouter()

# Brute-force himoyasi: 5 ta noto'g'ri urinish / 10 daqiqa
_MAX_FAILED_ATTEMPTS = 5
_LOCK_WINDOW_SECONDS = 600
_failed_logins: dict[tuple[str, str], list[float]] = {}


def _is_locked(ip: str, username: str) -> bool:
    key = (ip, username.lower())
    now = time.time()
    attempts = [t for t in _failed_logins.get(key, []) if now - t < _LOCK_WINDOW_SECONDS]
    _failed_logins[key] = attempts
    return len(attempts) >= _MAX_FAILED_ATTEMPTS


def _record_failed(ip: str, username: str) -> None:
    key = (ip, username.lower())
    now = time.time()
    attempts = [t for t in _failed_logins.get(key, []) if now - t < _LOCK_WINDOW_SECONDS]
    attempts.append(now)
    _failed_logins[key] = attempts


def _clear_failed(ip: str, username: str) -> None:
    _failed_logins.pop((ip, username.lower()), None)


def _extract_jti(token: str | None) -> str | None:
    if not token:
        return None
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        return payload.get("jti")
    except JWTError:
        return None


class TwoFactorToggleRequest(BaseModel):
    enabled: bool


async def _authenticate_user(
    db: AsyncSession, username: str, password: str, request: Request
) -> dict:
    clean_username = username.strip()
    client_ip = request.client.host if request.client else "unknown"
    if _is_locked(client_ip, clean_username):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Juda ko'p noto'g'ri urinish. 10 daqiqadan so'ng qayta urinib ko'ring.",
        )

    result = await db.execute(select(User).filter(User.username == clean_username))
    user = result.scalar_one_or_none()

    if not user or not verify_password(password, user.hashed_password):
        _record_failed(client_ip, clean_username)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Foydalanuvchi nomi yoki parol noto'g'ri.",
        )

    _clear_failed(client_ip, clean_username)

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Foydalanuvchi hisobi faol emas.",
        )

    # Transparent upgrade of legacy SHA-256 hashes to bcrypt
    if needs_password_rehash(user.hashed_password):
        user.hashed_password = get_password_hash(password)

    role_str = get_role_str(user)
    school_name = None
    if user.school_id:
        res_s = await db.execute(select(School).filter(School.id == user.school_id))
        s_obj = res_s.scalar_one_or_none()
        if s_obj:
            school_name = s_obj.name

    user_agent = (request.headers.get("user-agent") or "")[:290]
    session_obj = UserSession(
        user_id=user.id,
        ip_address=client_ip,
        user_agent=user_agent,
        is_revoked=False,
        created_at=get_local_now(),
        last_seen_at=get_local_now(),
    )
    db.add(session_obj)
    await db.flush()

    await record_audit(
        db,
        user=user,
        action="LOGIN",
        target_type="USER",
        target_id=user.id,
        details=f"Tizimga muvaffaqiyatli kirish ({role_str})",
        request=request,
    )
    await db.commit()

    access_token = create_access_token(
        data={
            "sub": user.username,
            "role": role_str,
            "school_id": user.school_id,
            "jti": session_obj.id,
        }
    )
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "role": role_str,
        "full_name": user.full_name or user.username,
        "school_id": user.school_id,
        "school_name": school_name,
    }


def _serialize_user(user: User, school_name: str | None, assigned_class: str | None = None) -> dict:
    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "full_name": user.full_name,
        "role": get_role_str(user),
        "school_id": user.school_id,
        "school_name": school_name,
        "teacher_id": user.teacher_id,
        "assigned_class": assigned_class,
        "is_superadmin": user.is_superadmin,
        "is_active": user.is_active,
        "two_factor_enabled": bool(getattr(user, "two_factor_enabled", False)),
        "created_at": user.created_at,
    }


@router.post("/login", response_model=Token, summary="Tizimga kirish (OAuth2 Form)")
async def login(
    request: Request,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: AsyncSession = Depends(get_db),
) -> Any:
    return await _authenticate_user(db, form_data.username, form_data.password, request)


@router.post("/login-json", response_model=Token, summary="Tizimga kirish (JSON formatda)")
async def login_json(
    request: Request,
    login_data: LoginRequest,
    db: AsyncSession = Depends(get_db),
) -> Any:
    return await _authenticate_user(db, login_data.username, login_data.password, request)


@router.get("/me", response_model=UserOut, summary="Joriy foydalanuvchi ma'lumotlari")
async def read_users_me(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    school_name = None
    if current_user.school_id:
        res_s = await db.execute(select(School).filter(School.id == current_user.school_id))
        s_obj = res_s.scalar_one_or_none()
        if s_obj:
            school_name = s_obj.name
    assigned_class = None
    if current_user.teacher_id:
        t_obj = (await db.execute(select(Teacher).filter(Teacher.id == current_user.teacher_id))).scalar_one_or_none()
        if t_obj:
            assigned_class = t_obj.class_name
    return _serialize_user(current_user, school_name, assigned_class)


@router.put("/profile", response_model=UserOut, summary="Profil ma'lumotlarini yangilash")
async def update_profile(
    request: Request,
    data: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    if data.full_name is not None:
        current_user.full_name = data.full_name.strip()
    if data.email is not None:
        clean_email = data.email.strip() or None
        if clean_email and clean_email != current_user.email:
            dup = (
                await db.execute(
                    select(User).filter(User.email == clean_email, User.id != current_user.id)
                )
            ).scalar_one_or_none()
            if dup:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Ushbu elektron pochta boshqa hisobga biriktirilgan.",
                )
        current_user.email = clean_email

    await record_audit(
        db,
        user=current_user,
        action="PROFILE_UPDATE",
        target_type="USER",
        target_id=current_user.id,
        details="Profil ma'lumotlari yangilandi",
        request=request,
    )
    await db.commit()
    await db.refresh(current_user)

    school_name = None
    if current_user.school_id:
        res_s = await db.execute(select(School).filter(School.id == current_user.school_id))
        s_obj = res_s.scalar_one_or_none()
        if s_obj:
            school_name = s_obj.name
    assigned_class = None
    if current_user.teacher_id:
        t_obj = (await db.execute(select(Teacher).filter(Teacher.id == current_user.teacher_id))).scalar_one_or_none()
        if t_obj:
            assigned_class = t_obj.class_name
    return _serialize_user(current_user, school_name, assigned_class)


@router.put("/change-password", summary="Parolni xavfsiz o'zgartirish")
async def change_password(
    request: Request,
    data: PasswordChangeRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    if not verify_password(data.current_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Hozirgi amaldagi parol noto'g'ri kiritildi.",
        )
    if len(data.new_password) < 6:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Yangi parol kamida 6 ta belgidan iborat bo'lishi kerak.",
        )
    current_user.hashed_password = get_password_hash(data.new_password)
    await record_audit(
        db,
        user=current_user,
        action="PASSWORD_CHANGE",
        target_type="USER",
        target_id=current_user.id,
        details="Foydalanuvchi paroli yangilandi",
        request=request,
    )
    await db.commit()
    return {"status": "ok", "message": "Parol muvaffaqiyatli yangilandi."}


@router.get("/sessions", summary="Joriy foydalanuvchining faol sessiyalari")
async def list_my_sessions(
    token: str | None = Depends(oauth2_scheme),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    current_jti = _extract_jti(token)
    rows = (
        await db.execute(
            select(UserSession)
            .filter(UserSession.user_id == current_user.id, UserSession.is_revoked == False)
            .order_by(UserSession.created_at.desc())
        )
    ).scalars().all()
    return [
        {
            "id": r.id,
            "ip_address": r.ip_address or "—",
            "user_agent": r.user_agent or "Noma'lum qurilma",
            "created_at": r.created_at.isoformat(),
            "is_current": bool(current_jti and r.id == current_jti),
        }
        for r in rows
    ]


@router.delete("/sessions/{session_id}", summary="Tanlangan sessiyani bekor qilish")
async def revoke_session(
    session_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    sess = (
        await db.execute(
            select(UserSession).filter(
                UserSession.id == session_id,
                UserSession.user_id == current_user.id,
            )
        )
    ).scalar_one_or_none()
    if not sess:
        raise HTTPException(status_code=404, detail="Sessiya topilmadi")
    sess.is_revoked = True
    await record_audit(
        db,
        user=current_user,
        action="SESSION_REVOKE",
        target_type="SESSION",
        target_id=session_id,
        details=f"Sessiya bekor qilindi ({sess.ip_address or '-'})",
        request=request,
    )
    await db.commit()
    return {"status": "revoked", "id": session_id}


@router.post("/sessions/revoke-all", summary="Barcha boshqa sessiyalardan chiqish")
async def revoke_other_sessions(
    request: Request,
    token: str | None = Depends(oauth2_scheme),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    current_jti = _extract_jti(token)
    rows = (
        await db.execute(
            select(UserSession).filter(
                UserSession.user_id == current_user.id,
                UserSession.is_revoked == False,
            )
        )
    ).scalars().all()
    count = 0
    for r in rows:
        if current_jti and r.id == current_jti:
            continue
        r.is_revoked = True
        count += 1
    await record_audit(
        db,
        user=current_user,
        action="SESSION_REVOKE_ALL",
        target_type="USER",
        target_id=current_user.id,
        details=f"{count} ta boshqa sessiya bekor qilindi",
        request=request,
    )
    await db.commit()
    return {"status": "ok", "revoked_count": count}


@router.put("/2fa", summary="2-bosqichli tasdiqlash holatini yoqish/o'chirish")
async def toggle_two_factor(
    request: Request,
    payload: TwoFactorToggleRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    current_user.two_factor_enabled = payload.enabled
    await record_audit(
        db,
        user=current_user,
        action="TWO_FACTOR_TOGGLE",
        target_type="USER",
        target_id=current_user.id,
        details=f"2FA: {'yoqildi' if payload.enabled else 'ochirildi'}",
        request=request,
    )
    await db.commit()
    return {"two_factor_enabled": current_user.two_factor_enabled}
