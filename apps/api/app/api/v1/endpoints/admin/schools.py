from datetime import datetime
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_superadmin
from app.core.config import get_local_now
from app.core.database import get_db
from app.core.security import get_password_hash
from app.models.attendance import AttendanceEventType, AttendanceLog
from app.models.device import Device
from app.models.school import School
from app.models.student import Student
from app.models.teacher import Teacher
from app.models.user import User, UserRole
from app.schemas.school import SchoolUpdate
from app.services.audit_service import get_role_str, record_audit

router = APIRouter()


class SchoolAccountSetRequest(BaseModel):
    username: str
    password: Optional[str] = None
    full_name: Optional[str] = None


@router.get("/schools/detailed", summary="Maktablar ro'yxati va statistikasi (N+1 siz)")
async def get_schools_detailed(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    if get_role_str(current_user) == UserRole.SCHOOL_ADMIN.value:
        schools = (
            await db.execute(select(School).filter(School.id == current_user.school_id))
        ).scalars().all()
    else:
        schools = (await db.execute(select(School).order_by(School.created_at.desc()))).scalars().all()

    if not schools:
        return []

    school_ids = [s.id for s in schools]
    today_start = datetime.combine(get_local_now().date(), datetime.min.time())

    # Aggregate students and classes per school
    st_rows = (
        await db.execute(
            select(Student.school_id, Student.class_name, func.count(Student.id))
            .filter(Student.school_id.in_(school_ids), Student.is_active == True)
            .group_by(Student.school_id, Student.class_name)
        )
    ).all()
    student_counts = {}
    classes_map = {}
    for sid, cls_name, cnt in st_rows:
        student_counts[sid] = student_counts.get(sid, 0) + int(cnt or 0)
        if cls_name:
            classes_map.setdefault(sid, set()).add(cls_name)

    # Teachers per school
    tc_rows = (
        await db.execute(
            select(Teacher.school_id, func.count(Teacher.id))
            .filter(Teacher.school_id.in_(school_ids), Teacher.is_active == True)
            .group_by(Teacher.school_id)
        )
    ).all()
    teacher_counts = {sid: int(cnt or 0) for sid, cnt in tc_rows}

    # Devices per school
    dev_rows = (
        await db.execute(
            select(Device.school_id, func.count(Device.id))
            .filter(Device.school_id.in_(school_ids), Device.is_active == True)
            .group_by(Device.school_id)
        )
    ).all()
    device_counts = {sid: int(cnt or 0) for sid, cnt in dev_rows}

    # Today's unique attended students per school
    att_rows = (
        await db.execute(
            select(Student.school_id, func.count(func.distinct(AttendanceLog.student_id)))
            .join(AttendanceLog.student)
            .filter(
                Student.school_id.in_(school_ids),
                AttendanceLog.event_time >= today_start,
                AttendanceLog.event_type == AttendanceEventType.ENTRY,
            )
            .group_by(Student.school_id)
        )
    ).all()
    present_counts = {sid: int(cnt or 0) for sid, cnt in att_rows}

    # School Admin logins (1 school = 1 login)
    user_rows = (
        await db.execute(
            select(User).filter(User.school_id.in_(school_ids), User.role == UserRole.SCHOOL_ADMIN)
        )
    ).scalars().all()
    admin_map = {u.school_id: u for u in user_rows}

    output = []
    for sc in schools:
        st_cnt = student_counts.get(sc.id, 0)
        pres_cnt = present_counts.get(sc.id, 0)
        rate = round((pres_cnt / st_cnt) * 100, 1) if st_cnt > 0 else 0.0
        classes_set = sorted(classes_map.get(sc.id, set()))
        admin_u = admin_map.get(sc.id)

        output.append({
            "id": sc.id,
            "name": sc.name,
            "code": sc.code,
            "address": sc.address,
            "phone": sc.phone,
            "admin_username": admin_u.username if admin_u else None,
            "admin_full_name": admin_u.full_name if admin_u else None,
            "has_login": bool(admin_u),
            "students_count": st_cnt,
            "present_today_count": pres_cnt,
            "attendance_rate": min(100.0, rate),
            "teachers_count": teacher_counts.get(sc.id, 0),
            "devices_count": device_counts.get(sc.id, 0),
            "classes_count": len(classes_set),
            "classes": classes_set,
            "created_at": sc.created_at,
        })

    return output


@router.get("/schools/{school_id}/classes", summary="Maktabdagi sinflar va statistikasi")
async def get_school_classes(
    school_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    if get_role_str(current_user) == UserRole.SCHOOL_ADMIN.value and current_user.school_id != school_id:
        raise HTTPException(status_code=403, detail="Boshqa maktab sinflarini ko'rish taqiqlangan.")

    students = (
        await db.execute(select(Student).filter(Student.school_id == school_id, Student.is_active == True))
    ).scalars().all()

    class_student_counts = {}
    for st in students:
        if st.class_name:
            class_student_counts[st.class_name] = class_student_counts.get(st.class_name, 0) + 1

    teachers = (
        await db.execute(select(Teacher).filter(Teacher.school_id == school_id, Teacher.is_active == True))
    ).scalars().all()
    class_teachers = {tc.class_name: tc.full_name for tc in teachers if tc.class_name}

    all_class_names = sorted(set(class_student_counts.keys()) | set(class_teachers.keys()))
    return [
        {
            "class_name": cls,
            "students_count": class_student_counts.get(cls, 0),
            "teacher_name": class_teachers.get(cls, "Sinf rahbari kiritilmagan"),
        }
        for cls in all_class_names
    ]


@router.get("/schools/{school_id}/account", summary="Maktabning yagona loginini ko'rish (Faqat Superadmin)")
async def get_school_account(
    school_id: str,
    current_user: User = Depends(require_superadmin),
    db: AsyncSession = Depends(get_db),
) -> Any:
    user = (
        await db.execute(select(User).filter(User.school_id == school_id, User.role == UserRole.SCHOOL_ADMIN))
    ).scalar_one_or_none()
    if not user:
        return {"has_account": False, "school_id": school_id}
    return {
        "has_account": True,
        "school_id": school_id,
        "user_id": user.id,
        "username": user.username,
        "full_name": user.full_name,
        "is_active": user.is_active,
        "created_at": user.created_at,
    }


@router.post("/schools/{school_id}/account", summary="Maktab yagona loginini yaratish yoki yangilash (1 maktab = 1 login)")
async def set_school_account(
    school_id: str,
    request: Request,
    payload: SchoolAccountSetRequest,
    current_user: User = Depends(require_superadmin),
    db: AsyncSession = Depends(get_db),
) -> Any:
    school = (await db.execute(select(School).filter(School.id == school_id))).scalar_one_or_none()
    if not school:
        raise HTTPException(status_code=404, detail="Maktab topilmadi")

    username = payload.username.strip().lower()
    if not username:
        raise HTTPException(status_code=400, detail="Foydalanuvchi nomi kiritilishi shart")

    existing_school_user = (
        await db.execute(select(User).filter(User.school_id == school_id, User.role == UserRole.SCHOOL_ADMIN))
    ).scalar_one_or_none()

    if existing_school_user:
        if existing_school_user.username != username:
            chk = (
                await db.execute(
                    select(User).filter(User.username == username, User.id != existing_school_user.id)
                )
            ).scalar_one_or_none()
            if chk:
                raise HTTPException(status_code=400, detail=f"'{username}' foydalanuvchi nomi allaqachon band.")
            existing_school_user.username = username

        if payload.password and payload.password.strip():
            if len(payload.password.strip()) < 6:
                raise HTTPException(status_code=400, detail="Parol kamida 6 ta belgidan iborat bo'lishi kerak")
            existing_school_user.hashed_password = get_password_hash(payload.password.strip())
        if payload.full_name:
            existing_school_user.full_name = payload.full_name.strip()

        await record_audit(
            db,
            user=current_user,
            action="SCHOOL_ACCOUNT_UPDATE",
            target_type="SCHOOL",
            target_id=school_id,
            details=f"{school.name} logini yangilandi (@{existing_school_user.username})",
            request=request,
        )
        await db.commit()
        await db.refresh(existing_school_user)
        return {
            "message": "Maktab logini va paroli muvaffaqiyatli yangilandi (1 maktab = 1 login)",
            "username": existing_school_user.username,
            "school_id": school_id,
        }

    chk = (await db.execute(select(User).filter(User.username == username))).scalar_one_or_none()
    if chk:
        raise HTTPException(status_code=400, detail=f"'{username}' foydalanuvchi nomi allaqachon band.")

    if not payload.password or len(payload.password.strip()) < 6:
        raise HTTPException(status_code=400, detail="Parol kamida 6 ta belgidan iborat bo'lishi kerak")

    new_user = User(
        school_id=school_id,
        username=username,
        full_name=payload.full_name.strip() if payload.full_name else f"{school.name} Ma'muri",
        email=f"{username}@edugate.uz",
        hashed_password=get_password_hash(payload.password.strip()),
        role=UserRole.SCHOOL_ADMIN,
        is_superadmin=False,
        is_active=True,
    )
    db.add(new_user)
    await record_audit(
        db,
        user=current_user,
        action="SCHOOL_ACCOUNT_CREATE",
        target_type="SCHOOL",
        target_id=school_id,
        details=f"{school.name} uchun login yaratildi (@{username})",
        request=request,
    )
    await db.commit()
    return {
        "message": "Maktab uchun yagona login muvaffaqiyatli yaratildi (1 maktab = 1 login)",
        "username": new_user.username,
        "school_id": school_id,
    }


@router.put("/schools/{school_id}", summary="Maktabni tahrirlash (Faqat Superadmin)")
async def update_school(
    school_id: str,
    request: Request,
    payload: SchoolUpdate,
    current_user: User = Depends(require_superadmin),
    db: AsyncSession = Depends(get_db),
) -> Any:
    school = (await db.execute(select(School).filter(School.id == school_id))).scalar_one_or_none()
    if not school:
        raise HTTPException(status_code=404, detail="Maktab topilmadi")

    data = payload.model_dump(exclude_unset=True)
    if data.get("code") and data["code"].strip() != school.code:
        dup = (
            await db.execute(select(School.id).filter(School.code == data["code"].strip(), School.id != school.id))
        ).scalar_one_or_none()
        if dup:
            raise HTTPException(status_code=400, detail=f"'{data['code']}' kodi allaqachon band.")

    for field, val in data.items():
        if val is not None:
            setattr(school, field, val.strip() if isinstance(val, str) else val)

    await record_audit(
        db,
        user=current_user,
        action="SCHOOL_UPDATE",
        target_type="SCHOOL",
        target_id=school.id,
        details=f"{school.name} yangilandi",
        request=request,
    )
    await db.commit()
    await db.refresh(school)
    return {"message": "Maktab muvaffaqiyatli yangilandi", "school": {"id": school.id, "name": school.name, "code": school.code}}


@router.delete("/schools/{school_id}", summary="Maktabni o'chirish (Faqat Superadmin)")
async def delete_school(
    school_id: str,
    request: Request,
    current_user: User = Depends(require_superadmin),
    db: AsyncSession = Depends(get_db),
) -> Any:
    school = (await db.execute(select(School).filter(School.id == school_id))).scalar_one_or_none()
    if not school:
        raise HTTPException(status_code=404, detail="Maktab topilmadi")

    sc_name = school.name
    await db.delete(school)
    await record_audit(
        db,
        user=current_user,
        action="SCHOOL_DELETE",
        target_type="SCHOOL",
        target_id=school_id,
        details=f"{sc_name} maktabi o'chirildi",
        request=request,
    )
    await db.commit()
    return {"message": "Maktab muvaffaqiyatli o'chirildi"}
