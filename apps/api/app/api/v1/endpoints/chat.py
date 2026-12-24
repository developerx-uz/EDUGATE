from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.chat import ChatMessage
from app.models.school import School
from app.models.user import User, UserRole
from app.services.audit_service import get_role_str

router = APIRouter()

GENERAL_ROOM_ID = "general"


class ChatMessageCreate(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)


def _can_access_room(user: User, room_id: str) -> bool:
    role = get_role_str(user)
    if room_id == GENERAL_ROOM_ID:
        return True
    if role in (UserRole.SUPERADMIN.value, UserRole.MINISTRY_VIEWER.value):
        return room_id.startswith("school:")
    if user.school_id and room_id == f"school:{user.school_id}":
        return True
    return False


@router.get("/rooms", summary="Foydalanuvchi uchun mavjud chat xonalari")
async def list_chat_rooms(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    role = get_role_str(current_user)
    rooms = [
        {
            "id": GENERAL_ROOM_ID,
            "title": "Umumiy kanal (Barcha adminlar)",
            "type": "GENERAL",
        }
    ]

    if role in (UserRole.SUPERADMIN.value, UserRole.MINISTRY_VIEWER.value):
        schools = (await db.execute(select(School).order_by(School.name.asc()))).scalars().all()
        for sc in schools:
            rooms.append(
                {
                    "id": f"school:{sc.id}",
                    "title": sc.name,
                    "type": "SCHOOL",
                }
            )
    elif current_user.school_id:
        sc = (
            await db.execute(select(School).filter(School.id == current_user.school_id))
        ).scalar_one_or_none()
        rooms.append(
            {
                "id": f"school:{current_user.school_id}",
                "title": f"{sc.name if sc else 'Maktab'} — Markaz bilan aloqa",
                "type": "SCHOOL",
            }
        )

    # Attach latest message preview per room
    for room in rooms:
        last_msg = (
            await db.execute(
                select(ChatMessage)
                .filter(ChatMessage.room_id == room["id"])
                .order_by(desc(ChatMessage.created_at))
                .limit(1)
            )
        ).scalar_one_or_none()
        room["last_message"] = last_msg.text[:80] if last_msg else None
        room["last_message_at"] = last_msg.created_at.isoformat() if last_msg else None

    return rooms


@router.get("/rooms/{room_id}/messages", summary="Chat xonasi xabarlari")
async def list_room_messages(
    room_id: str,
    limit: int = Query(100, ge=1, le=300),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    if not _can_access_room(current_user, room_id):
        raise HTTPException(status_code=403, detail="Bu chat xonasiga kirish huquqingiz yo'q.")

    rows = (
        await db.execute(
            select(ChatMessage)
            .filter(ChatMessage.room_id == room_id)
            .order_by(desc(ChatMessage.created_at))
            .limit(limit)
        )
    ).scalars().all()
    rows.reverse()
    return [
        {
            "id": m.id,
            "room_id": m.room_id,
            "sender_id": m.sender_id,
            "sender_name": m.sender_name,
            "sender_role": m.sender_role,
            "text": m.text,
            "created_at": m.created_at.isoformat() if m.created_at else "",
        }
        for m in rows
    ]


@router.post("/rooms/{room_id}/messages", summary="Chat xonasiga xabar yuborish")
async def send_room_message(
    room_id: str,
    payload: ChatMessageCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    if not _can_access_room(current_user, room_id):
        raise HTTPException(status_code=403, detail="Bu chat xonasiga xabar yuborish huquqingiz yo'q.")

    text = payload.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Xabar matni bo'sh bo'lishi mumkin emas.")

    msg = ChatMessage(
        room_id=room_id,
        sender_id=current_user.id,
        sender_name=current_user.full_name or current_user.username,
        sender_role=get_role_str(current_user),
        text=text,
    )
    db.add(msg)
    await db.commit()
    await db.refresh(msg)
    return {
        "id": msg.id,
        "room_id": msg.room_id,
        "sender_id": msg.sender_id,
        "sender_name": msg.sender_name,
        "sender_role": msg.sender_role,
        "text": msg.text,
        "created_at": msg.created_at.isoformat() if msg.created_at else "",
    }
