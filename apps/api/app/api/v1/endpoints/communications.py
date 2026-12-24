from typing import Any, Optional
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_local_now
from app.core.database import get_db
from app.api.deps import get_current_user, require_superadmin
from app.models.message import Announcement, SupportTicket
from app.models.school import School
from app.models.user import User, UserRole
from app.services.audit_service import get_role_str, record_audit

router = APIRouter()


class AnnouncementCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    body: str = Field(..., min_length=2, max_length=4000)
    target_scope: str = Field(default="ALL", pattern="^(ALL|SCHOOLS|TEACHERS|SCHOOL)$")
    school_id: Optional[str] = None


class SupportTicketCreate(BaseModel):
    subject: str = Field(..., min_length=2, max_length=160)
    message: str = Field(..., min_length=4, max_length=4000)


class SupportTicketReply(BaseModel):
    reply_text: Optional[str] = Field(None, max_length=4000)
    status: str = Field(default="ANSWERED", pattern="^(OPEN|ANSWERED|CLOSED)$")


@router.get("/announcements", summary="Foydalanuvchi uchun ko'rinadigan rasmiy bildirishnomalar")
async def list_announcements(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    role_str = get_role_str(current_user)
    rows = (
        await db.execute(select(Announcement).order_by(Announcement.created_at.desc()).limit(100))
    ).scalars().all()

    filtered = []
    for r in rows:
        if role_str == UserRole.SUPERADMIN.value or role_str == UserRole.MINISTRY_VIEWER.value:
            filtered.append(r)
        elif role_str == UserRole.SCHOOL_ADMIN.value:
            if r.target_scope in ("ALL", "SCHOOLS") or (
                r.target_scope == "SCHOOL" and r.school_id == current_user.school_id
            ):
                filtered.append(r)
        elif role_str == UserRole.TEACHER.value:
            if r.target_scope in ("ALL", "TEACHERS") or (
                r.target_scope == "SCHOOL" and r.school_id == current_user.school_id
            ):
                filtered.append(r)

    school_ids = {r.school_id for r in filtered if r.school_id}
    school_map: dict[str, str] = {}
    if school_ids:
        sc_rows = (
            await db.execute(select(School.id, School.name).filter(School.id.in_(school_ids)))
        ).all()
        school_map = {sid: sname for sid, sname in sc_rows}

    return [
        {
            "id": r.id,
            "sender_name": r.sender_name,
            "sender_role": r.sender_role,
            "target_scope": r.target_scope,
            "school_id": r.school_id,
            "school_name": school_map.get(r.school_id) if r.school_id else None,
            "title": r.title,
            "body": r.body,
            "created_at": r.created_at.isoformat(),
        }
        for r in filtered
    ]


@router.post("/announcements", status_code=status.HTTP_201_CREATED, summary="Yangi bildirishnoma yuborish (Faqat /admin va /edu)")
async def create_announcement(
    request: Request,
    payload: AnnouncementCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    role_str = get_role_str(current_user)
    if role_str not in (UserRole.SUPERADMIN.value, UserRole.MINISTRY_VIEWER.value):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bildirishnoma yuborish faqat Dasturchilar (/admin) va Xalq Ta'limi (/edu) uchun ruxsat etilgan.",
        )

    sc_id = payload.school_id if payload.target_scope == "SCHOOL" else None
    if payload.target_scope == "SCHOOL" and not sc_id:
        raise HTTPException(status_code=400, detail="Aniq maktab tanlanishi shart.")

    row = Announcement(
        sender_user_id=current_user.id,
        sender_name=current_user.full_name or current_user.username,
        sender_role=role_str,
        target_scope=payload.target_scope,
        school_id=sc_id,
        title=payload.title.strip(),
        body=payload.body.strip(),
    )
    db.add(row)
    await record_audit(
        db,
        user=current_user,
        action="ANNOUNCEMENT_CREATE",
        target_type="ANNOUNCEMENT",
        target_id=payload.target_scope,
        details=f"{row.title} ({row.target_scope})",
        request=request,
    )
    await db.commit()
    await db.refresh(row)
    return {
        "id": row.id,
        "sender_name": row.sender_name,
        "sender_role": row.sender_role,
        "target_scope": row.target_scope,
        "school_id": row.school_id,
        "title": row.title,
        "body": row.body,
        "created_at": row.created_at.isoformat(),
    }


@router.delete("/announcements/{ann_id}", summary="Bildirishnomani o'chirish")
async def delete_announcement(
    ann_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    row = (await db.execute(select(Announcement).filter(Announcement.id == ann_id))).scalar_one_or_none()
    if not row:
        raise HTTPException(status_code=404, detail="Bildirishnoma topilmadi")
    role_str = get_role_str(current_user)
    if role_str != UserRole.SUPERADMIN.value and row.sender_user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Ushbu bildirishnomani o'chirish huquqi yo'q.")
    await db.delete(row)
    await db.commit()
    return {"status": "deleted", "id": ann_id}


@router.get("/support", summary="Support murojaatlari ro'yxati")
async def list_support_tickets(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    role_str = get_role_str(current_user)
    query = select(SupportTicket).order_by(SupportTicket.created_at.desc())
    if role_str != UserRole.SUPERADMIN.value:
        query = query.filter(SupportTicket.sender_user_id == current_user.id)
    rows = (await db.execute(query.limit(100))).scalars().all()

    school_ids = {r.school_id for r in rows if r.school_id}
    school_map: dict[str, str] = {}
    if school_ids:
        sc_rows = (
            await db.execute(select(School.id, School.name).filter(School.id.in_(school_ids)))
        ).all()
        school_map = {sid: sname for sid, sname in sc_rows}

    return [
        {
            "id": r.id,
            "sender_name": r.sender_name,
            "sender_role": r.sender_role,
            "school_id": r.school_id,
            "school_name": school_map.get(r.school_id) if r.school_id else None,
            "subject": r.subject,
            "message": r.message,
            "status": r.status,
            "reply_text": r.reply_text,
            "replied_by": r.replied_by,
            "created_at": r.created_at.isoformat(),
            "updated_at": r.updated_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/support", status_code=status.HTTP_201_CREATED, summary="Dasturchilarga yangi Support murojaati yuborish")
async def create_support_ticket(
    request: Request,
    payload: SupportTicketCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    role_str = get_role_str(current_user)
    row = SupportTicket(
        sender_user_id=current_user.id,
        sender_name=current_user.full_name or current_user.username,
        sender_role=role_str,
        school_id=current_user.school_id,
        subject=payload.subject.strip(),
        message=payload.message.strip(),
        status="OPEN",
    )
    db.add(row)
    await record_audit(
        db,
        user=current_user,
        action="SUPPORT_CREATE",
        target_type="SUPPORT",
        target_id=row.subject[:40],
        details=f"Yangi murojaat: {row.subject}",
        request=request,
    )
    await db.commit()
    await db.refresh(row)
    return {
        "id": row.id,
        "sender_name": row.sender_name,
        "sender_role": row.sender_role,
        "school_id": row.school_id,
        "subject": row.subject,
        "message": row.message,
        "status": row.status,
        "reply_text": row.reply_text,
        "replied_by": row.replied_by,
        "created_at": row.created_at.isoformat(),
        "updated_at": row.updated_at.isoformat(),
    }


@router.patch("/support/{ticket_id}", summary="Support murojaatiga javob berish (Faqat /admin)")
async def reply_support_ticket(
    ticket_id: str,
    request: Request,
    payload: SupportTicketReply,
    current_user: User = Depends(require_superadmin),
    db: AsyncSession = Depends(get_db),
) -> Any:
    row = (await db.execute(select(SupportTicket).filter(SupportTicket.id == ticket_id))).scalar_one_or_none()
    if not row:
        raise HTTPException(status_code=404, detail="Murojaat topilmadi")
    if payload.reply_text is not None:
        row.reply_text = payload.reply_text.strip() or None
        row.replied_by = current_user.full_name or current_user.username
    row.status = payload.status
    row.updated_at = get_local_now()
    await record_audit(
        db,
        user=current_user,
        action="SUPPORT_REPLY",
        target_type="SUPPORT",
        target_id=ticket_id,
        details=f"Murojaat holati: {row.status}",
        request=request,
    )
    await db.commit()
    return {
        "id": row.id,
        "status": row.status,
        "reply_text": row.reply_text,
        "replied_by": row.replied_by,
        "updated_at": row.updated_at.isoformat(),
    }
