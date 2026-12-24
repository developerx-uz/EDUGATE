from datetime import timedelta
from typing import List, Optional
import json
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import case, func, select
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings, get_local_now
from app.core.database import get_db
from app.core.security import generate_device_token
from app.models.attendance import AttendanceEventType, AttendanceLog, AttendanceStatus
from app.models.device import Device
from app.models.school import School
from app.models.student import Student
from app.models.user import User, UserRole
from app.schemas.device import DeviceCreate, DeviceUpdate, DeviceHeartbeatRequest, DeviceOut
from app.api.deps import get_current_user, get_current_device, require_not_read_only
from app.services.audit_service import record_audit

router = APIRouter()


def is_device_online(dev: Device) -> bool:
    if not dev.is_active or not dev.last_heartbeat:
        return False
    age = (get_local_now() - dev.last_heartbeat).total_seconds()
    return age <= settings.DEVICE_OFFLINE_SECONDS


def serialize_device(dev: Device, school_name: Optional[str] = None) -> dict:
    return {
        "id": dev.id,
        "school_id": dev.school_id,
        "school_name": school_name or (dev.school.name if getattr(dev, "school", None) else "Noma'lum"),
        "name": dev.name,
        "device_token": dev.device_token,
        "device_type": dev.device_type,
        "direction": dev.direction,
        "ip_address": dev.ip_address,
        "location_description": dev.location_description,
        "is_active": dev.is_active,
        "is_online": is_device_online(dev),
        "last_heartbeat": dev.last_heartbeat,
        "created_at": dev.created_at,
    }


@router.post("/", response_model=DeviceOut, status_code=status.HTTP_201_CREATED, summary="Yangi kamera/turniketni ro'yxatdan o'tkazish")
async def create_device(
    request: Request,
    device_in: DeviceCreate,
    current_user: User = Depends(require_not_read_only),
    db: AsyncSession = Depends(get_db),
):
    effective_school_id = (
        current_user.school_id
        if current_user.role == UserRole.SCHOOL_ADMIN
        else (device_in.school_id or current_user.school_id)
    )
    if not effective_school_id:
        raise HTTPException(status_code=400, detail="Maktab tanlanishi shart")

    school = (
        await db.execute(select(School).filter(School.id == effective_school_id))
    ).scalar_one_or_none()
    if not school:
        raise HTTPException(status_code=404, detail="Tanlangan maktab topilmadi")

    token = generate_device_token()
    device = Device(
        school_id=effective_school_id,
        name=device_in.name.strip(),
        device_token=token,
        device_type=device_in.device_type,
        direction=device_in.direction,
        ip_address=device_in.ip_address.strip() if device_in.ip_address else None,
        location_description=device_in.location_description.strip() if device_in.location_description else None,
    )
    db.add(device)
    await db.flush()
    await record_audit(
        db,
        user=current_user,
        action="DEVICE_CREATE",
        target_type="DEVICE",
        target_id=device.id,
        details=f"{device.name} ({device.device_type.value}) qo'shildi",
        request=request,
    )
    await db.commit()
    await db.refresh(device)
    return serialize_device(device, school.name)


@router.get("/", response_model=List[DeviceOut], summary="Barcha kameralar va qurilmalar ro'yxati")
async def list_devices(
    school_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    effective_school_id = (
        current_user.school_id
        if current_user.role == UserRole.SCHOOL_ADMIN
        else (school_id or current_user.school_id)
    )
    query = select(Device).options(selectinload(Device.school))
    if effective_school_id:
        query = query.filter(Device.school_id == effective_school_id)
    result = await db.execute(query.order_by(Device.created_at.desc()))
    return [serialize_device(d) for d in result.scalars().all()]


@router.put("/{device_id}", response_model=DeviceOut, summary="Qurilma sozlamalarini tahrirlash")
async def update_device(
    device_id: str,
    request: Request,
    payload: DeviceUpdate,
    current_user: User = Depends(require_not_read_only),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Device).options(selectinload(Device.school)).filter(Device.id == device_id)
    )
    device = result.scalar_one_or_none()
    if not device:
        raise HTTPException(status_code=404, detail="Qurilma topilmadi")

    if current_user.role == UserRole.SCHOOL_ADMIN and device.school_id != current_user.school_id:
        raise HTTPException(status_code=403, detail="Boshqa maktab qurilmasini tahrirlash taqiqlangan.")

    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(device, field, val.strip() if isinstance(val, str) else val)

    await record_audit(
        db,
        user=current_user,
        action="DEVICE_UPDATE",
        target_type="DEVICE",
        target_id=device.id,
        details=f"{device.name} yangilandi (is_active={device.is_active})",
        request=request,
    )
    await db.commit()
    await db.refresh(device)
    return serialize_device(device)


def _build_ota_payload(current_version: Optional[str] = None) -> dict:
    has_release = bool(settings.EDGE_UPDATE_URL and settings.EDGE_UPDATE_SHA256)
    update_required = bool(
        has_release
        and current_version is not None
        and current_version.strip() != settings.EDGE_LATEST_VERSION.strip()
    )
    return {
        "latest_version": settings.EDGE_LATEST_VERSION,
        "update_required": update_required,
        "download_url": settings.EDGE_UPDATE_URL if has_release else None,
        "sha256": settings.EDGE_UPDATE_SHA256 if has_release else None,
    }


@router.get("/ota-manifest", summary="Edge qurilma uchun avtomatik OTA yangilanish ma'lumoti")
async def get_ota_manifest(
    current_version: Optional[str] = None,
    device: Device = Depends(get_current_device),
):
    return {
        "device_id": device.id,
        **_build_ota_payload(current_version),
    }


@router.post("/heartbeat", summary="Kamera/Turniket jonli aloqa (Heartbeat) signali")
async def device_heartbeat(
    payload: DeviceHeartbeatRequest = DeviceHeartbeatRequest(),
    device: Device = Depends(get_current_device),
    db: AsyncSession = Depends(get_db),
):
    now_local = get_local_now()
    device.last_heartbeat = now_local
    if payload.ip_address:
        device.ip_address = payload.ip_address.strip()
    await db.commit()
    return {
        "status": "ok",
        "device_id": device.id,
        "device_name": device.name,
        "last_heartbeat": now_local.isoformat(),
        "ota": _build_ota_payload(payload.edge_version),
    }


@router.get("/face-gallery", summary="Kamera/Edge qurilma uchun maktab o'quvchilarining yuz vektorlari")
async def get_device_face_gallery(
    device: Device = Depends(get_current_device),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(Student)
            .filter(
                Student.school_id == device.school_id,
                Student.is_active == True,
                Student.face_encoding.is_not(None),
            )
            .order_by(Student.class_name.asc(), Student.last_name.asc())
        )
    ).scalars().all()

    items = []
    for st in rows:
        raw = (st.face_encoding or "").strip()
        if not raw.startswith("{"):
            continue
        try:
            parsed = json.loads(raw)
        except json.JSONDecodeError:
            continue
        vector = parsed.get("vector")
        if not isinstance(vector, list) or len(vector) < 32:
            continue
        items.append(
            {
                "student_id": st.id,
                "student_code": st.student_code,
                "full_name": st.full_name,
                "class_name": st.class_name,
                "model": parsed.get("model", "sface_onnx"),
                "vector": vector,
            }
        )

    return {
        "school_id": device.school_id,
        "device_id": device.id,
        "count": len(items),
        "synced_at": get_local_now().isoformat(),
        "students": items,
    }


@router.get("/{device_id}/logs", summary="Kamera/qurilmaning oxirgi N soatdagi (standart 24 soat) hodisalari")
async def get_device_logs(
    device_id: str,
    hours: int = Query(24, ge=1, le=168, description="Necha soat orqaga ko'rish (1-168)"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    device = (await db.execute(select(Device).filter(Device.id == device_id))).scalar_one_or_none()
    if not device:
        raise HTTPException(status_code=404, detail="Qurilma topilmadi")
    if current_user.role == UserRole.SCHOOL_ADMIN and device.school_id != current_user.school_id:
        raise HTTPException(status_code=403, detail="Boshqa maktab qurilmasi tarixini ko'rish taqiqlangan.")

    now = get_local_now()
    since = now - timedelta(hours=hours)

    summary_row = (
        await db.execute(
            select(
                func.count(AttendanceLog.id),
                func.coalesce(func.sum(case((AttendanceLog.event_type == AttendanceEventType.ENTRY, 1), else_=0)), 0),
                func.coalesce(func.sum(case((AttendanceLog.event_type == AttendanceEventType.EXIT, 1), else_=0)), 0),
                func.coalesce(func.sum(case((AttendanceLog.status == AttendanceStatus.LATE, 1), else_=0)), 0),
                func.count(func.distinct(AttendanceLog.student_id)),
            ).filter(
                AttendanceLog.device_id == device_id,
                AttendanceLog.event_time >= since,
            )
        )
    ).one()

    logs = (
        await db.execute(
            select(AttendanceLog)
            .options(selectinload(AttendanceLog.student))
            .filter(
                AttendanceLog.device_id == device_id,
                AttendanceLog.event_time >= since,
            )
            .order_by(AttendanceLog.event_time.desc())
            .offset(offset)
            .limit(limit)
        )
    ).scalars().all()

    return {
        "device_id": device.id,
        "device_name": device.name,
        "hours": hours,
        "since": since.isoformat(),
        "until": now.isoformat(),
        "summary": {
            "total_events": int(summary_row[0] or 0),
            "entries": int(summary_row[1] or 0),
            "exits": int(summary_row[2] or 0),
            "lates": int(summary_row[3] or 0),
            "unique_students": int(summary_row[4] or 0),
        },
        "logs": [
            {
                "id": log.id,
                "student_id": log.student_id,
                "student_name": log.student.full_name if log.student else "Noma'lum",
                "student_code": log.student.student_code if log.student else "",
                "class_name": log.student.class_name if log.student else "",
                "event_type": log.event_type.value if hasattr(log.event_type, "value") else str(log.event_type),
                "status": log.status.value if hasattr(log.status, "value") else str(log.status),
                "confidence": log.confidence,
                "event_time": log.event_time.isoformat() if log.event_time else "",
                "snapshot_path": log.snapshot_path,
            }
            for log in logs
        ],
    }
