import csv
import io
from datetime import datetime, timedelta
from typing import Any, Optional

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import Response
from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user
from app.core.config import get_local_now, settings
from app.core.database import get_db
from app.models.attendance import AttendanceEventType, AttendanceLog, AttendanceStatus
from app.models.device import Device
from app.models.parent import Parent
from app.models.school import School
from app.models.student import Student
from app.models.teacher import Teacher
from app.models.user import User, UserRole
from app.services.audit_service import get_role_str, record_audit

router = APIRouter()


def _girl_sql_expr():
    safe_pinfl = func.coalesce(Student.pinfl, "")
    safe_gender = func.coalesce(Student.gender, "")
    return (
        (safe_gender == "F")
        | (
            (safe_gender == "")
            & (
                safe_pinfl.like("4%")
                | safe_pinfl.like("6%")
                | (
                    (~safe_pinfl.like("3%"))
                    & (~safe_pinfl.like("5%"))
                    & (Student.last_name.ilike("%va") | Student.last_name.ilike("%qizi"))
                )
            )
        )
    )


def _csv_safe(val: Any) -> str:
    if val is None or val == "":
        return "-"
    s = str(val)
    if s != "-" and s[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + s
    return s


async def _get_aggregated_stats(db: AsyncSession, school_id: Optional[str] = None) -> dict:
    now = get_local_now()
    today_start = datetime.combine(now.date(), datetime.min.time())
    online_cutoff = now - timedelta(seconds=settings.DEVICE_OFFLINE_SECONDS)

    if school_id:
        schools_count = 1
    else:
        schools_count = (await db.execute(select(func.count(School.id)))).scalar() or 0

    girl_expr = _girl_sql_expr()
    st_stmt = select(
        func.count(Student.id),
        func.coalesce(func.sum(case((girl_expr, 1), else_=0)), 0),
    ).filter(Student.is_active == True)
    if school_id:
        st_stmt = st_stmt.filter(Student.school_id == school_id)
    st_row = (await db.execute(st_stmt)).one()
    students_count = int(st_row[0] or 0)
    girls_count = int(st_row[1] or 0)
    boys_count = max(0, students_count - girls_count)

    tc_stmt = select(func.count(Teacher.id)).filter(Teacher.is_active == True)
    if school_id:
        tc_stmt = tc_stmt.filter(Teacher.school_id == school_id)
    teachers_count = int((await db.execute(tc_stmt)).scalar() or 0)

    dev_stmt = select(
        func.count(Device.id),
        func.coalesce(
            func.sum(
                case(
                    ((Device.last_heartbeat.is_not(None)) & (Device.last_heartbeat >= online_cutoff), 1),
                    else_=0,
                )
            ),
            0,
        ),
    ).filter(Device.is_active == True)
    if school_id:
        dev_stmt = dev_stmt.filter(Device.school_id == school_id)
    dev_row = (await db.execute(dev_stmt)).one()
    devices_count = int(dev_row[0] or 0)
    online_devices_count = int(dev_row[1] or 0)

    if school_id:
        parents_count = int(
            (
                await db.execute(
                    select(func.count(func.distinct(Parent.id)))
                    .join(Parent.students)
                    .filter(Student.school_id == school_id)
                )
            ).scalar()
            or 0
        )
    else:
        parents_count = int((await db.execute(select(func.count(Parent.id)))).scalar() or 0)

    log_stmt = select(
        func.count(AttendanceLog.id),
        func.coalesce(func.sum(case((AttendanceLog.event_type == AttendanceEventType.ENTRY, 1), else_=0)), 0),
        func.coalesce(func.sum(case((AttendanceLog.event_type == AttendanceEventType.EXIT, 1), else_=0)), 0),
        func.coalesce(func.sum(case((AttendanceLog.status == AttendanceStatus.LATE, 1), else_=0)), 0),
        func.coalesce(
            func.sum(
                case(
                    (
                        (AttendanceLog.event_type == AttendanceEventType.ENTRY)
                        & (AttendanceLog.status == AttendanceStatus.ON_TIME),
                        1,
                    ),
                    else_=0,
                )
            ),
            0,
        ),
        func.coalesce(func.sum(case((AttendanceLog.status == AttendanceStatus.EARLY_LEAVE, 1), else_=0)), 0),
        func.count(
            func.distinct(
                case(
                    (AttendanceLog.event_type == AttendanceEventType.ENTRY, AttendanceLog.student_id),
                    else_=None,
                )
            )
        ),
    ).filter(AttendanceLog.event_time >= today_start)
    if school_id:
        log_stmt = log_stmt.join(AttendanceLog.student).filter(Student.school_id == school_id)

    l_row = (await db.execute(log_stmt)).one()
    total_today_events = int(l_row[0] or 0)
    today_entries = int(l_row[1] or 0)
    today_exits = int(l_row[2] or 0)
    today_lates = int(l_row[3] or 0)
    today_ontime = int(l_row[4] or 0)
    today_early_leaves = int(l_row[5] or 0)
    unique_present_today = int(l_row[6] or 0)

    return {
        "schools_count": schools_count,
        "students_count": students_count,
        "boys_count": boys_count,
        "girls_count": girls_count,
        "teachers_count": teachers_count,
        "devices_count": devices_count,
        "online_devices_count": online_devices_count,
        "parents_count": parents_count,
        "today_entries": today_entries,
        "today_exits": today_exits,
        "today_lates": today_lates,
        "today_ontime": today_ontime,
        "today_early_leaves": today_early_leaves,
        "unique_present_today": unique_present_today,
        "_total_today_events": total_today_events,
    }


@router.get("/stats", summary="Dashboard Asosiy Statistikasi (Rolga moslashgan)")
async def get_dashboard_stats(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    sc_id = current_user.school_id if get_role_str(current_user) == UserRole.SCHOOL_ADMIN.value else None
    stats = await _get_aggregated_stats(db, sc_id)
    stats.pop("_total_today_events", None)
    return stats


@router.get("/realtime/pulse", summary="Real-time 1s Auto-Refresh Pulse & State Delta")
async def get_realtime_pulse(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    now = get_local_now()
    today_start = datetime.combine(now.date(), datetime.min.time())
    is_school = get_role_str(current_user) == UserRole.SCHOOL_ADMIN.value
    sc_id = current_user.school_id if is_school else None

    stats = await _get_aggregated_stats(db, sc_id)
    total_today_events = stats.pop("_total_today_events", 0)

    logs_query = (
        select(AttendanceLog)
        .join(AttendanceLog.student)
        .options(
            selectinload(AttendanceLog.student).selectinload(Student.school),
            selectinload(AttendanceLog.device),
        )
        .filter(AttendanceLog.event_time >= today_start)
        .order_by(AttendanceLog.event_time.desc())
        .limit(25)
    )
    if sc_id:
        logs_query = logs_query.filter(Student.school_id == sc_id)

    logs = (await db.execute(logs_query)).scalars().all()
    serialized_logs = []
    for l in logs:
        st = l.student
        serialized_logs.append({
            "id": l.id,
            "student_id": l.student_id,
            "student_name": st.full_name if st else "Noma'lum",
            "student_code": st.student_code if st else "",
            "school_id": st.school_id if st else None,
            "school_name": st.school.name if (st and st.school) else None,
            "device_name": l.device.name if l.device else "Turniket",
            "class_name": st.class_name if st else "",
            "event_type": l.event_type.value if hasattr(l.event_type, "value") else str(l.event_type),
            "status": l.status.value if hasattr(l.status, "value") else str(l.status),
            "confidence": l.confidence,
            "event_time": l.event_time.isoformat() if l.event_time else "",
            "snapshot_path": l.snapshot_path,
            "is_notified": l.is_notified,
        })

    latest_log_id = serialized_logs[0]["id"] if serialized_logs else "none"
    version_hash = (
        f"{stats['schools_count']}_{stats['students_count']}_{stats['teachers_count']}_"
        f"{stats['devices_count']}_{stats['online_devices_count']}_{stats['parents_count']}_"
        f"{total_today_events}_{stats['today_lates']}_{latest_log_id}"
    )

    return {
        "status": "ok",
        "server_time": now.isoformat(),
        "stats": stats,
        "today_logs": serialized_logs,
        "counts": {
            "schools": stats["schools_count"],
            "students": stats["students_count"],
            "teachers": stats["teachers_count"],
            "devices": stats["devices_count"],
            "online_devices": stats["online_devices_count"],
            "parents": stats["parents_count"],
            "logs": total_today_events,
        },
        "version_hash": version_hash,
    }


@router.get("/stats/weekly", summary="Haftalik Davomat Statistikasi (Rolga moslashgan)")
async def get_weekly_stats(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    today = get_local_now().date()
    start_date = today - timedelta(days=6)
    range_start = datetime.combine(start_date, datetime.min.time())
    range_end = datetime.combine(today, datetime.max.time())

    is_school = get_role_str(current_user) == UserRole.SCHOOL_ADMIN.value
    sc_id = current_user.school_id if is_school else None

    query = select(AttendanceLog.event_time, AttendanceLog.status).filter(
        AttendanceLog.event_time >= range_start,
        AttendanceLog.event_time <= range_end,
        AttendanceLog.event_type == AttendanceEventType.ENTRY,
    )
    if sc_id:
        query = query.join(AttendanceLog.student).filter(Student.school_id == sc_id)

    rows = (await db.execute(query)).all()
    buckets = {}
    for ev_time, st_status in rows:
        if not ev_time:
            continue
        d_key = ev_time.date()
        b = buckets.setdefault(d_key, {"on_time": 0, "late": 0})
        if st_status == AttendanceStatus.LATE:
            b["late"] += 1
        elif st_status == AttendanceStatus.ON_TIME:
            b["on_time"] += 1

    day_names = ["Dush", "Sesh", "Chor", "Pay", "Jum", "Shan", "Yak"]
    days_data = []
    for i in range(6, -1, -1):
        d = today - timedelta(days=i)
        b = buckets.get(d, {"on_time": 0, "late": 0})
        days_data.append({
            "date": d.strftime("%Y-%m-%d"),
            "day_name": day_names[d.weekday()],
            "on_time": b["on_time"],
            "late": b["late"],
            "total": b["on_time"] + b["late"],
        })
    return days_data


@router.get("/reports/summary", summary="Kunlik/Haftalik/Oylik Tahliliy Hisobot")
async def get_reports_summary(
    period: str = Query("daily", pattern="^(daily|weekly|monthly)$"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Any:
    today = get_local_now().date()
    if period == "daily":
        start_d = today
    elif period == "weekly":
        start_d = today - timedelta(days=6)
    else:
        start_d = today.replace(day=1)

    start_dt = datetime.combine(start_d, datetime.min.time())
    sc_id = current_user.school_id if get_role_str(current_user) == UserRole.SCHOOL_ADMIN.value else None

    st_q = select(func.count(Student.id)).filter(Student.is_active == True)
    if sc_id:
        st_q = st_q.filter(Student.school_id == sc_id)
    total_students = int((await db.execute(st_q)).scalar() or 0)

    log_q = select(
        func.coalesce(func.sum(case((AttendanceLog.event_type == AttendanceEventType.ENTRY, 1), else_=0)), 0),
        func.coalesce(func.sum(case((AttendanceLog.event_type == AttendanceEventType.EXIT, 1), else_=0)), 0),
        func.coalesce(
            func.sum(
                case(
                    ((AttendanceLog.event_type == AttendanceEventType.ENTRY) & (AttendanceLog.status == AttendanceStatus.ON_TIME), 1),
                    else_=0,
                )
            ),
            0,
        ),
        func.coalesce(func.sum(case((AttendanceLog.status == AttendanceStatus.LATE, 1), else_=0)), 0),
        func.coalesce(func.sum(case((AttendanceLog.status == AttendanceStatus.EARLY_LEAVE, 1), else_=0)), 0),
        func.count(
            func.distinct(
                case((AttendanceLog.event_type == AttendanceEventType.ENTRY, AttendanceLog.student_id), else_=None)
            )
        ),
    ).filter(AttendanceLog.event_time >= start_dt)
    if sc_id:
        log_q = log_q.join(AttendanceLog.student).filter(Student.school_id == sc_id)

    row = (await db.execute(log_q)).one()
    entries = int(row[0] or 0)
    exits = int(row[1] or 0)
    on_time = int(row[2] or 0)
    late = int(row[3] or 0)
    early_leave = int(row[4] or 0)
    unique_students = int(row[5] or 0)
    attendance_rate = round((unique_students / total_students) * 100, 1) if total_students > 0 else 0.0

    return {
        "period": period,
        "start_date": start_d.isoformat(),
        "end_date": today.isoformat(),
        "total_students": total_students,
        "unique_students_attended": unique_students,
        "attendance_rate": min(100.0, attendance_rate),
        "entries": entries,
        "exits": exits,
        "on_time": on_time,
        "late": late,
        "early_leave": early_leave,
    }


@router.get("/reports/export-csv", summary="Haqiqiy Davomat va O'quvchilar Hisoboti (CSV)")
async def export_attendance_report_csv(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    output = io.StringIO()
    output.write("\ufeff")
    writer = csv.writer(output, delimiter=";")

    writer.writerow([
        "O'quvchi ID",
        "F.I.SH",
        "Maktab",
        "Sinf",
        "Jinsi",
        "O'quvchi Kodi",
        "RFID",
        "JSHSHIR",
        "Yuz ID",
        "Hodisalar Soni",
        "Holati",
    ])

    logs_count_subq = (
        select(AttendanceLog.student_id, func.count(AttendanceLog.id).label("cnt"))
        .group_by(AttendanceLog.student_id)
        .subquery()
    )

    query = (
        select(Student, func.coalesce(logs_count_subq.c.cnt, 0))
        .outerjoin(logs_count_subq, Student.id == logs_count_subq.c.student_id)
        .options(selectinload(Student.school))
        .filter(Student.is_active == True)
    )
    if get_role_str(current_user) == UserRole.SCHOOL_ADMIN.value:
        query = query.filter(Student.school_id == current_user.school_id)

    query = query.order_by(Student.class_name.asc(), Student.last_name.asc())
    rows = (await db.execute(query)).all()

    for st, logs_count in rows:
        school_name = st.school.name if st.school else "-"
        has_face = "Ha" if (st.face_encoding or st.photo_path) else "Yo'q"
        gender_label = "Qiz" if st.inferred_gender == "F" else "O'g'il"

        writer.writerow([
            _csv_safe(st.id),
            _csv_safe(st.full_name),
            _csv_safe(school_name),
            _csv_safe(st.class_name),
            gender_label,
            _csv_safe(st.student_code),
            _csv_safe(st.rfid_card_id),
            _csv_safe(st.pinfl),
            has_face,
            int(logs_count or 0),
            "Faol" if st.is_active else "Nofaol",
        ])

    await record_audit(
        db,
        user=current_user,
        action="REPORT_EXPORT_CSV",
        target_type="REPORT",
        details=f"CSV hisobot yuklab olindi ({len(rows)} ta o'quvchi)",
        request=request,
    )
    await db.commit()

    csv_data = output.getvalue()
    filename = f"edugate_davomat_{get_local_now().date().strftime('%Y_%m_%d')}.csv"

    return Response(
        content=csv_data,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
