from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user, require_not_read_only, require_school_admin
from app.core.config import get_local_now, settings
from app.core.database import get_db
from app.models.device import Device
from app.models.parent import Parent
from app.models.student import Student
from app.models.user import User, UserRole
from app.schemas.student import StudentUpdate
from app.services.audit_service import get_role_str, record_audit

router = APIRouter()


@router.get("/students/all", summary="Barcha o'quvchilar (Boshqaruv uchun)")
async def get_all_students(
    school_id: Optional[str] = Query(None),
    class_name: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    effective_school_id = (
        current_user.school_id if get_role_str(current_user) == UserRole.SCHOOL_ADMIN.value else school_id
    )

    query = select(Student).options(selectinload(Student.school)).filter(Student.is_active == True)
    if effective_school_id:
        query = query.filter(Student.school_id == effective_school_id)
    if class_name:
        query = query.filter(Student.class_name == class_name)

    students = (await db.execute(query.order_by(Student.created_at.desc()))).scalars().all()
    return [
        {
            "id": st.id,
            "school_id": st.school_id,
            "school_name": st.school.name if st.school else "Biriktirilmagan",
            "first_name": st.first_name,
            "last_name": st.last_name,
            "full_name": st.full_name,
            "student_code": st.student_code,
            "class_name": st.class_name,
            "pinfl": st.pinfl,
            "gender": st.inferred_gender,
            "rfid_card_id": st.rfid_card_id,
            "photo_path": st.photo_path,
            "has_face_encoding": bool(st.face_encoding or st.photo_path),
            "is_active": st.is_active,
            "created_at": st.created_at,
        }
        for st in students
    ]


@router.put("/students/{student_id}", summary="O'quvchini tahrirlash")
async def update_student(
    student_id: str,
    request: Request,
    payload: StudentUpdate,
    current_user: User = Depends(require_school_admin),
    db: AsyncSession = Depends(get_db),
) -> Any:
    student = (await db.execute(select(Student).filter(Student.id == student_id))).scalar_one_or_none()
    if not student:
        raise HTTPException(status_code=404, detail="O'quvchi topilmadi")

    data = payload.model_dump(exclude_unset=True)
    if get_role_str(current_user) == UserRole.SCHOOL_ADMIN.value:
        if student.school_id != current_user.school_id:
            raise HTTPException(status_code=403, detail="Boshqa maktab o'quvchisini tahrirlash huquqi mavjud emas.")
        data.pop("school_id", None)

    if data.get("student_code"):
        new_code = str(data["student_code"]).strip()
        if new_code != student.student_code:
            dup = (
                await db.execute(select(Student.id).filter(Student.student_code == new_code, Student.id != student.id))
            ).scalar_one_or_none()
            if dup:
                raise HTTPException(status_code=400, detail=f"'{new_code}' o'quvchi kodi band.")

    for field, val in data.items():
        if field == "school_id" and get_role_str(current_user) != UserRole.SUPERADMIN.value:
            continue
        if val is not None:
            setattr(student, field, val.strip() if isinstance(val, str) else val)

    await record_audit(
        db,
        user=current_user,
        action="STUDENT_UPDATE",
        target_type="STUDENT",
        target_id=student.id,
        details=f"{student.full_name} ma'lumotlari yangilandi",
        request=request,
    )
    await db.commit()
    await db.refresh(student)
    return {
        "message": "O'quvchi ma'lumotlari muvaffaqiyatli yangilandi",
        "student": {
            "id": student.id,
            "first_name": student.first_name,
            "last_name": student.last_name,
            "class_name": student.class_name,
            "student_code": student.student_code,
        },
    }


@router.delete("/students/{student_id}", summary="O'quvchini o'chirish")
async def delete_student(
    student_id: str,
    request: Request,
    current_user: User = Depends(require_school_admin),
    db: AsyncSession = Depends(get_db),
) -> Any:
    student = (await db.execute(select(Student).filter(Student.id == student_id))).scalar_one_or_none()
    if not student:
        raise HTTPException(status_code=404, detail="O'quvchi topilmadi")

    if get_role_str(current_user) == UserRole.SCHOOL_ADMIN.value and student.school_id != current_user.school_id:
        raise HTTPException(status_code=403, detail="Boshqa maktab o'quvchisini o'chirish taqiqlangan.")

    st_name = student.full_name
    await db.delete(student)
    await record_audit(
        db,
        user=current_user,
        action="STUDENT_DELETE",
        target_type="STUDENT",
        target_id=student_id,
        details=f"{st_name} o'chirildi",
        request=request,
    )
    await db.commit()
    return {"message": "O'quvchi muvaffaqiyatli o'chirildi"}


@router.get("/devices/all", summary="Barcha qurilmalar va kameralar")
async def get_all_devices(
    school_id: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    effective_school_id = (
        current_user.school_id if get_role_str(current_user) == UserRole.SCHOOL_ADMIN.value else school_id
    )
    now = get_local_now()

    query = select(Device).options(selectinload(Device.school))
    if effective_school_id:
        query = query.filter(Device.school_id == effective_school_id)

    devices = (await db.execute(query.order_by(Device.created_at.desc()))).scalars().all()
    return [
        {
            "id": dev.id,
            "school_id": dev.school_id,
            "school_name": dev.school.name if dev.school else "Noma'lum",
            "name": dev.name,
            "device_token": dev.device_token,
            "device_type": dev.device_type,
            "direction": dev.direction,
            "ip_address": dev.ip_address,
            "location_description": dev.location_description,
            "is_active": dev.is_active,
            "is_online": bool(
                dev.is_active
                and dev.last_heartbeat
                and (now - dev.last_heartbeat).total_seconds() <= settings.DEVICE_OFFLINE_SECONDS
            ),
            "last_heartbeat": dev.last_heartbeat,
            "created_at": dev.created_at,
        }
        for dev in devices
    ]


@router.delete("/devices/{device_id}", summary="Qurilmani o'chirish")
async def delete_device(
    device_id: str,
    request: Request,
    current_user: User = Depends(require_not_read_only),
    db: AsyncSession = Depends(get_db),
) -> Any:
    device = (await db.execute(select(Device).filter(Device.id == device_id))).scalar_one_or_none()
    if not device:
        raise HTTPException(status_code=404, detail="Qurilma topilmadi")

    if get_role_str(current_user) == UserRole.SCHOOL_ADMIN.value and device.school_id != current_user.school_id:
        raise HTTPException(status_code=403, detail="Boshqa maktab qurilmasini o'chirish taqiqlangan.")

    dev_name = device.name
    await db.delete(device)
    await record_audit(
        db,
        user=current_user,
        action="DEVICE_DELETE",
        target_type="DEVICE",
        target_id=device_id,
        details=f"{dev_name} qurilmasi o'chirildi",
        request=request,
    )
    await db.commit()
    return {"message": "Qurilma muvaffaqiyatli o'chirildi"}


@router.get("/parents", summary="Ota-onalar ro'yxati va Telegram Status")
async def get_parents(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    query = select(Parent).options(selectinload(Parent.students)).order_by(Parent.created_at.desc())
    if get_role_str(current_user) == UserRole.SCHOOL_ADMIN.value:
        query = query.join(Parent.students).filter(Student.school_id == current_user.school_id).distinct()

    parents = (await db.execute(query)).scalars().all()
    return [
        {
            "id": p.id,
            "phone_number": p.phone_number,
            "telegram_chat_id": p.telegram_chat_id,
            "is_verified": p.is_verified,
            "full_name": p.full_name,
            "students": [s.full_name for s in p.students],
            "created_at": p.created_at,
        }
        for p in parents
    ]
