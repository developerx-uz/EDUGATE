import secrets
import string
from datetime import datetime, timedelta
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user, require_not_read_only, require_school_admin, require_superadmin
from app.core.config import get_local_now, settings
from app.core.database import get_db
from app.core.security import get_password_hash
from app.models.absence import AbsenceRequest
from app.models.attendance import AttendanceLog, AttendanceStatus
from app.models.audit import AuditLog
from app.models.class_schedule import ClassSchedule
from app.models.device import Device
from app.models.holiday import Holiday
from app.models.lead import LeadOrder
from app.models.school import School
from app.models.session import UserSession
from app.models.setting import SystemSetting
from app.models.student import Student
from app.models.user import User, UserRole
from app.schemas.parent_order import SystemSettingsOut, SystemSettingsUpdate
from app.services.audit_service import get_role_str, record_audit
from app.services.settings_service import get_effective_settings

router = APIRouter()


def _generate_strong_password(length: int = 14) -> str:
    alphabet = string.ascii_letters + string.digits + "!@#$%&*-_"
    return "".join(secrets.choice(alphabet) for _ in range(length))


class AdminUserCreate(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    full_name: str = Field(..., min_length=2, max_length=120)
    email: Optional[str] = None
    role: str = Field(..., pattern="^(SUPERADMIN|MINISTRY_VIEWER|SCHOOL_ADMIN|TEACHER)$")
    school_id: Optional[str] = None


class AdminUserUpdate(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=120)
    role: Optional[str] = Field(None, pattern="^(SUPERADMIN|MINISTRY_VIEWER|SCHOOL_ADMIN|TEACHER)$")
    is_active: Optional[bool] = None


@router.get("/users", summary="Barcha boshqaruvchilar va foydalanuvchilar ro'yxati (Faqat Superadmin)")
async def list_admin_users(
    current_user: User = Depends(require_superadmin),
    db: AsyncSession = Depends(get_db),
) -> Any:
    schools = (await db.execute(select(School))).scalars().all()
    school_map = {s.id: s.name for s in schools}
    rows = (await db.execute(select(User).order_by(User.created_at.desc()))).scalars().all()
    return [
        {
            "id": u.id,
            "username": u.username,
            "full_name": u.full_name,
            "email": u.email,
            "role": u.role.value if hasattr(u.role, "value") else str(u.role),
            "school_id": u.school_id,
            "school_name": school_map.get(u.school_id) if u.school_id else None,
            "is_active": u.is_active,
            "is_superadmin": u.is_superadmin,
            "created_at": u.created_at.isoformat() if u.created_at else "",
        }
        for u in rows
    ]


@router.post("/users", summary="Yangi boshqaruvchi yaratish (avtomatik kuchli parol bilan)")
async def create_admin_user(
    request: Request,
    payload: AdminUserCreate,
    current_user: User = Depends(require_superadmin),
    db: AsyncSession = Depends(get_db),
) -> Any:
    username = payload.username.strip().lower()
    existing = (await db.execute(select(User).filter(User.username == username))).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=400, detail=f"'{username}' logini allaqachon band.")

    role_enum = UserRole(payload.role)
    if role_enum == UserRole.SCHOOL_ADMIN and not payload.school_id:
        raise HTTPException(status_code=400, detail="Maktab ma'muri uchun maktab tanlanishi shart.")

    generated_password = _generate_strong_password()
    user = User(
        username=username,
        full_name=payload.full_name.strip(),
        email=(payload.email or f"{username}@edugate.uz").strip().lower(),
        hashed_password=get_password_hash(generated_password),
        role=role_enum,
        school_id=payload.school_id or None,
        is_superadmin=(role_enum == UserRole.SUPERADMIN),
        is_active=True,
    )
    db.add(user)
    await db.flush()
    await record_audit(
        db,
        user=current_user,
        action="USER_CREATE",
        target_type="USER",
        target_id=user.id,
        details=f"Yangi boshqaruvchi yaratildi: @{username} ({role_enum.value})",
        request=request,
    )
    await db.commit()
    await db.refresh(user)
    return {
        "id": user.id,
        "username": user.username,
        "full_name": user.full_name,
        "role": role_enum.value,
        "generated_password": generated_password,
    }


@router.put("/users/{user_id}", summary="Boshqaruvchi ma'lumotlarini tahrirlash (Faqat Superadmin)")
async def update_admin_user(
    user_id: str,
    request: Request,
    payload: AdminUserUpdate,
    current_user: User = Depends(require_superadmin),
    db: AsyncSession = Depends(get_db),
) -> Any:
    user = (await db.execute(select(User).filter(User.id == user_id))).scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="Foydalanuvchi topilmadi")

    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.role is not None:
        role_enum = UserRole(payload.role)
        user.role = role_enum
        user.is_superadmin = role_enum == UserRole.SUPERADMIN
    if payload.is_active is not None:
        if user.id == current_user.id and not payload.is_active:
            raise HTTPException(status_code=400, detail="O'zingizning hisobingizni o'chira olmaysiz.")
        user.is_active = payload.is_active

    await record_audit(
        db,
        user=current_user,
        action="USER_UPDATE",
        target_type="USER",
        target_id=user.id,
        details=f"Boshqaruvchi yangilandi: @{user.username} (active={user.is_active})",
        request=request,
    )
    await db.commit()
    return {"status": "ok", "id": user.id}


@router.post("/users/{user_id}/reset-password", summary="Boshqaruvchi parolini serverda avtomatik yangilash")
async def reset_admin_user_password(
    user_id: str,
    request: Request,
    current_user: User = Depends(require_superadmin),
    db: AsyncSession = Depends(get_db),
) -> Any:
    user = (await db.execute(select(User).filter(User.id == user_id))).scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="Foydalanuvchi topilmadi")

    generated_password = _generate_strong_password()
    user.hashed_password = get_password_hash(generated_password)

    # Eski sessiyalarni bekor qilamiz
    sessions = (
        await db.execute(
            select(UserSession).filter(UserSession.user_id == user.id, UserSession.is_revoked == False)
        )
    ).scalars().all()
    for sess in sessions:
        sess.is_revoked = True

    await record_audit(
        db,
        user=current_user,
        action="USER_PASSWORD_RESET",
        target_type="USER",
        target_id=user.id,
        details=f"@{user.username} paroli avtomatik yangilandi ({len(sessions)} ta sessiya bekor qilindi)",
        request=request,
    )
    await db.commit()
    return {
        "status": "ok",
        "username": user.username,
        "generated_password": generated_password,
    }


@router.get("/notifications", summary="Jonli Tizim Bildirishnomalari")
async def get_admin_notifications(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    now = get_local_now()
    today_start = datetime.combine(now.date(), datetime.min.time())
    online_cutoff = now - timedelta(seconds=settings.DEVICE_OFFLINE_SECONDS)
    role_str = get_role_str(current_user)
    sc_id = current_user.school_id if role_str == UserRole.SCHOOL_ADMIN.value else None

    items = []

    # 1. Bugungi kechikishlar
    late_q = (
        select(AttendanceLog)
        .join(AttendanceLog.student)
        .options(selectinload(AttendanceLog.student))
        .filter(AttendanceLog.event_time >= today_start, AttendanceLog.status == AttendanceStatus.LATE)
        .order_by(AttendanceLog.event_time.desc())
        .limit(8)
    )
    if sc_id:
        late_q = late_q.filter(Student.school_id == sc_id)
    for l in (await db.execute(late_q)).scalars().all():
        items.append({
            "id": f"late_{l.id}",
            "type": "late",
            "icon": "fa-clock",
            "color": "text-amber-400",
            "text": f"{l.student.full_name if l.student else 'O\'quvchi'} ({l.student.class_name if l.student else ''}) darsga kechikib keldi",
            "time": l.event_time.strftime("%H:%M:%S"),
        })

    # 2. Sababli arizalar (PENDING)
    abs_q = (
        select(AbsenceRequest)
        .join(AbsenceRequest.student)
        .options(selectinload(AbsenceRequest.student))
        .filter(AbsenceRequest.status == "PENDING")
        .order_by(AbsenceRequest.created_at.desc())
        .limit(5)
    )
    if sc_id:
        abs_q = abs_q.filter(Student.school_id == sc_id)
    for r in (await db.execute(abs_q)).scalars().all():
        items.append({
            "id": f"abs_{r.id}",
            "type": "absence",
            "icon": "fa-file-medical",
            "color": "text-sky-400",
            "text": f"Sababli ariza: {r.student.full_name if r.student else ''} — {r.reason[:60]}",
            "time": r.created_at.strftime("%d.%m %H:%M"),
        })

    # 3. Aloqasiz qurilmalar
    dev_q = select(Device).filter(
        Device.is_active == True,
        (Device.last_heartbeat.is_(None)) | (Device.last_heartbeat < online_cutoff),
    ).limit(5)
    if sc_id:
        dev_q = dev_q.filter(Device.school_id == sc_id)
    for d in (await db.execute(dev_q)).scalars().all():
        items.append({
            "id": f"dev_{d.id}",
            "type": "device",
            "icon": "fa-video-slash",
            "color": "text-rose-400",
            "text": f"Qurilma signali kutilmoqda: {d.name}",
            "time": d.last_heartbeat.strftime("%d.%m %H:%M") if d.last_heartbeat else "Hali ulanmagan",
        })

    # 4. Yangi arizalar (Faqat Superadmin / Monitoring)
    if role_str != UserRole.SCHOOL_ADMIN.value:
        leads = (
            await db.execute(
                select(LeadOrder).filter(LeadOrder.status == "NEW").order_by(LeadOrder.created_at.desc()).limit(5)
            )
        ).scalars().all()
        for ld in leads:
            items.append({
                "id": f"lead_{ld.id}",
                "type": "lead",
                "icon": "fa-paper-plane",
                "color": "text-emerald-400",
                "text": f"Yangi ariza: {ld.full_name} ({ld.school_info or ld.phone})",
                "time": ld.created_at.strftime("%d.%m %H:%M"),
            })

    return items


@router.get("/audit-logs", summary="Tizim Audit Jurnali")
async def get_audit_logs(
    limit: int = Query(50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    query = select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit)
    if get_role_str(current_user) == UserRole.SCHOOL_ADMIN.value:
        query = query.filter(AuditLog.school_id == current_user.school_id)

    rows = (await db.execute(query)).scalars().all()
    return [
        {
            "id": a.id,
            "username": a.username,
            "role": a.role,
            "action": a.action,
            "target_type": a.target_type,
            "details": a.details,
            "ip_address": a.ip_address,
            "created_at": a.created_at.isoformat() if a.created_at else "",
        }
        for a in rows
    ]


@router.get("/settings", response_model=SystemSettingsOut, summary="Tizim sozlamalarini olish")
async def get_system_settings(
    school_id: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    role_str = get_role_str(current_user)
    if role_str == UserRole.SCHOOL_ADMIN.value:
        sc_id = current_user.school_id
    else:
        sc_id = school_id or None
    eff = await get_effective_settings(db, sc_id)
    return SystemSettingsOut(
        school_start_time=eff.school_start_time,
        late_threshold_minutes=eff.late_threshold_minutes,
        school_end_time=eff.school_end_time,
        debounce_minutes=eff.debounce_minutes,
        language=eff.language,
        admin_chat_id=eff.admin_chat_id,
        notify_late=eff.notify_late,
        notify_entry=eff.notify_entry,
        notify_exit=eff.notify_exit,
        bot_token_configured=eff.bot_token_configured,
    )


@router.put("/settings", response_model=SystemSettingsOut, summary="Maktab sozlamalarini saqlash (Faqat maktab)")
async def update_system_settings(
    request: Request,
    payload: SystemSettingsUpdate,
    school_id: Optional[str] = Query(None),
    current_user: User = Depends(require_school_admin),
    db: AsyncSession = Depends(get_db),
) -> Any:
    role_str = get_role_str(current_user)
    sc_id = current_user.school_id

    if sc_id:
        row = (await db.execute(select(SystemSetting).filter(SystemSetting.school_id == sc_id))).scalar_one_or_none()
    else:
        row = (await db.execute(select(SystemSetting).filter(SystemSetting.school_id.is_(None)))).scalar_one_or_none()

    if not row:
        row = SystemSetting(school_id=sc_id)
        db.add(row)

    for field, val in payload.model_dump(exclude_unset=True).items():
        if field == "admin_chat_id" and role_str == UserRole.SCHOOL_ADMIN.value:
            continue  # Global admin chat faqat superadmin uchun
        setattr(row, field, val)

    await record_audit(
        db,
        user=current_user,
        action="SETTINGS_UPDATE",
        target_type="SETTINGS",
        target_id=sc_id or "global",
        details="Tizim va bildirishnoma sozlamalari yangilandi",
        request=request,
    )
    await db.commit()

    eff = await get_effective_settings(db, sc_id)
    return SystemSettingsOut(
        school_start_time=eff.school_start_time,
        late_threshold_minutes=eff.late_threshold_minutes,
        school_end_time=eff.school_end_time,
        debounce_minutes=eff.debounce_minutes,
        language=eff.language,
        admin_chat_id=eff.admin_chat_id,
        notify_late=eff.notify_late,
        notify_entry=eff.notify_entry,
        notify_exit=eff.notify_exit,
        bot_token_configured=eff.bot_token_configured,
    )


class ClassScheduleUpsert(BaseModel):
    class_name: str = Field(..., min_length=1, max_length=32)
    shift_name: str = Field(default="1-smena", max_length=32)
    school_start_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    school_end_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    late_threshold_minutes: int = Field(default=15, ge=0, le=120)


@router.get("/class-schedules", summary="Sinf/smena bo'yicha dars vaqtlari ro'yxati")
async def list_class_schedules(
    school_id: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    role_str = get_role_str(current_user)
    sc_id = current_user.school_id if role_str == UserRole.SCHOOL_ADMIN.value else school_id
    query = select(ClassSchedule).order_by(ClassSchedule.class_name.asc())
    if sc_id:
        query = query.filter(ClassSchedule.school_id == sc_id)
    rows = (await db.execute(query)).scalars().all()
    return [
        {
            "id": r.id,
            "school_id": r.school_id,
            "class_name": r.class_name,
            "shift_name": r.shift_name,
            "school_start_time": r.school_start_time,
            "school_end_time": r.school_end_time,
            "late_threshold_minutes": r.late_threshold_minutes,
        }
        for r in rows
    ]


@router.put("/class-schedules", summary="Sinf/smena uchun dars vaqtini saqlash (Faqat maktab)")
async def upsert_class_schedule(
    request: Request,
    payload: ClassScheduleUpsert,
    current_user: User = Depends(require_school_admin),
    db: AsyncSession = Depends(get_db),
) -> Any:
    cname = payload.class_name.strip()
    existing = (
        await db.execute(
            select(ClassSchedule).filter(
                ClassSchedule.school_id == current_user.school_id,
                ClassSchedule.class_name == cname,
            )
        )
    ).scalar_one_or_none()
    if existing:
        existing.shift_name = payload.shift_name.strip()
        existing.school_start_time = payload.school_start_time
        existing.school_end_time = payload.school_end_time
        existing.late_threshold_minutes = payload.late_threshold_minutes
        row = existing
    else:
        row = ClassSchedule(
            school_id=current_user.school_id,
            class_name=cname,
            shift_name=payload.shift_name.strip(),
            school_start_time=payload.school_start_time,
            school_end_time=payload.school_end_time,
            late_threshold_minutes=payload.late_threshold_minutes,
        )
        db.add(row)

    await record_audit(
        db,
        user=current_user,
        action="CLASS_SCHEDULE_UPDATE",
        target_type="CLASS_SCHEDULE",
        target_id=cname,
        details=f"{cname} ({row.shift_name}): {row.school_start_time}-{row.school_end_time}",
        request=request,
    )
    await db.commit()
    await db.refresh(row)
    return {
        "id": row.id,
        "school_id": row.school_id,
        "class_name": row.class_name,
        "shift_name": row.shift_name,
        "school_start_time": row.school_start_time,
        "school_end_time": row.school_end_time,
        "late_threshold_minutes": row.late_threshold_minutes,
    }


@router.delete("/class-schedules/{schedule_id}", summary="Sinf/smena vaqtini o'chirish (Faqat maktab)")
async def delete_class_schedule(
    schedule_id: str,
    current_user: User = Depends(require_school_admin),
    db: AsyncSession = Depends(get_db),
) -> Any:
    row = (await db.execute(select(ClassSchedule).filter(ClassSchedule.id == schedule_id))).scalar_one_or_none()
    if not row:
        raise HTTPException(status_code=404, detail="Sinf jadvali topilmadi")
    if row.school_id != current_user.school_id:
        raise HTTPException(status_code=403, detail="Boshqa maktab jadvalini o'chirish taqiqlangan.")
    active_count = (
        await db.execute(
            select(func.count(Student.id)).filter(
                Student.school_id == current_user.school_id,
                Student.class_name == row.class_name,
                Student.is_active == True,
            )
        )
    ).scalar() or 0
    if active_count > 0:
        raise HTTPException(
            status_code=400,
            detail=(
                f"'{row.class_name}' sinfida {active_count} ta faol o'quvchi bor. "
                "Tarixiy davomatni yo'qotmaslik uchun avval o'quvchilarni ko'chiring yoki arxivlang."
            ),
        )
    await db.delete(row)
    await db.commit()
    return {"status": "deleted", "id": schedule_id}


class HolidayCreate(BaseModel):
    date_str: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    title: str = Field(..., min_length=2, max_length=120)
    holiday_type: str = Field(default="BREAK", pattern="^(STATE_HOLIDAY|BREAK|CLOSURE)$")


@router.get("/holidays", summary="Dam olish kunlari, bayramlar va ta'tillar ro'yxati")
async def list_holidays(
    school_id: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    role_str = get_role_str(current_user)
    sc_id = current_user.school_id if role_str == UserRole.SCHOOL_ADMIN.value else school_id
    query = select(Holiday).order_by(Holiday.date_str.asc())
    if sc_id:
        query = query.filter((Holiday.school_id.is_(None)) | (Holiday.school_id == sc_id))
    rows = (await db.execute(query)).scalars().all()
    return [
        {
            "id": r.id,
            "school_id": r.school_id,
            "date_str": r.date_str,
            "title": r.title,
            "holiday_type": r.holiday_type,
        }
        for r in rows
    ]


@router.post("/holidays", summary="Yangi dam olish kuni / ta'til qo'shish")
async def create_holiday(
    request: Request,
    payload: HolidayCreate,
    current_user: User = Depends(require_not_read_only),
    db: AsyncSession = Depends(get_db),
) -> Any:
    role_str = get_role_str(current_user)
    sc_id = current_user.school_id if role_str == UserRole.SCHOOL_ADMIN.value else None
    htype = "STATE_HOLIDAY" if sc_id is None else payload.holiday_type
    row = Holiday(
        school_id=sc_id,
        date_str=payload.date_str,
        title=payload.title.strip(),
        holiday_type=htype,
    )
    db.add(row)
    await record_audit(
        db,
        user=current_user,
        action="HOLIDAY_CREATE",
        target_type="HOLIDAY",
        target_id=row.date_str,
        details=f"{row.date_str} — {row.title}",
        request=request,
    )
    await db.commit()
    await db.refresh(row)
    return {
        "id": row.id,
        "school_id": row.school_id,
        "date_str": row.date_str,
        "title": row.title,
        "holiday_type": row.holiday_type,
    }


@router.delete("/holidays/{holiday_id}", summary="Dam olish kunini o'chirish")
async def delete_holiday(
    holiday_id: str,
    current_user: User = Depends(require_not_read_only),
    db: AsyncSession = Depends(get_db),
) -> Any:
    row = (await db.execute(select(Holiday).filter(Holiday.id == holiday_id))).scalar_one_or_none()
    if not row:
        raise HTTPException(status_code=404, detail="Dam olish kuni topilmadi")
    role_str = get_role_str(current_user)
    if role_str == UserRole.SCHOOL_ADMIN.value and row.school_id != current_user.school_id:
        raise HTTPException(status_code=403, detail="Faqat o'z maktabingiz dam olish kunini o'chira olasiz.")
    await db.delete(row)
    await db.commit()
    return {"status": "deleted", "id": holiday_id}
