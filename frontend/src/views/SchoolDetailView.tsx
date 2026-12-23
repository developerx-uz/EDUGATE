import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  ChevronRight,
  ClipboardCheck,
  GraduationCap,
  Save,
  Settings,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import { api } from '../lib/api'
import type {
  ClassSchedule,
  DailyAttendanceSummary,
  School,
  SchoolClassSummary,
  Student,
  Teacher,
} from '../types'
import { StatusBadge } from '../components/StatusBadge'

interface SchoolDetailViewProps {
  school: School
  onBack?: () => void
  hideBack?: boolean
  canEditClassSettings?: boolean
}

type InnerTab = 'classes' | 'teachers' | 'attendance'

export function SchoolDetailView({
  school,
  onBack,
  hideBack,
  canEditClassSettings = false,
}: SchoolDetailViewProps) {
  const [innerTab, setInnerTab] = useState<InnerTab>('classes')
  const [selectedClass, setSelectedClass] = useState<string | null>(null)
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [loading, setLoading] = useState(true)

  const [classes, setClasses] = useState<SchoolClassSummary[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [teachers, setTeachers] = useState<Teacher[]>([])
  const [schedules, setSchedules] = useState<ClassSchedule[]>([])
  const [summary, setSummary] = useState<DailyAttendanceSummary | null>(null)

  // Class settings modal ("Sinf Sozlamalari")
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [schedSaving, setSchedSaving] = useState(false)
  const [schedMsg, setSchedMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [schedForm, setSchedForm] = useState({
    shift_name: '1-smena',
    school_start_time: '08:00',
    school_end_time: '13:00',
    late_threshold_minutes: 15,
  })

  useEffect(() => {
    let active = true
    setLoading(true)
    Promise.all([
      api.getSchoolClasses(school.id).catch(() => []),
      api.getStudents(school.id).catch(() => []),
      api.getTeachers().catch(() => []),
      api.getClassSchedules(school.id).catch(() => []),
      api.getDailySummary({ date, school_id: school.id }).catch(() => null),
    ])
      .then(([cls, stu, tch, sch, sum]) => {
        if (!active) return
        setClasses(Array.isArray(cls) ? cls : [])
        setStudents(Array.isArray(stu) ? stu : [])
        setTeachers(
          (Array.isArray(tch) ? tch : []).filter((t) => t.school_id === school.id),
        )
        setSchedules(Array.isArray(sch) ? sch : [])
        setSummary(sum)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [school.id, date])

  const scheduleByClass = useMemo(() => {
    const map = new Map<string, ClassSchedule>()
    for (const s of schedules) {
      map.set(s.class_name.trim().toLowerCase(), s)
    }
    return map
  }, [schedules])

  function openClassSettings() {
    if (!selectedClass) return
    const existing = scheduleByClass.get(selectedClass.trim().toLowerCase())
    setSchedForm({
      shift_name: existing?.shift_name || '1-smena',
      school_start_time: existing?.school_start_time || '08:00',
      school_end_time: existing?.school_end_time || '13:00',
      late_threshold_minutes: existing?.late_threshold_minutes ?? 15,
    })
    setSchedMsg(null)
    setSettingsOpen(true)
  }

  async function saveClassSettings(e: FormEvent) {
    e.preventDefault()
    if (!selectedClass) return
    setSchedSaving(true)
    setSchedMsg(null)
    try {
      const saved = await api.upsertClassSchedule({
        class_name: selectedClass,
        ...schedForm,
      })
      setSchedules((prev) => {
        const rest = prev.filter(
          (r) => r.class_name.trim().toLowerCase() !== selectedClass.trim().toLowerCase(),
        )
        return [...rest, saved]
      })
      setSchedMsg({ ok: true, text: 'Sinf vaqtlari muvaffaqiyatli saqlandi.' })
    } catch (err) {
      setSchedMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Saqlashda xatolik',
      })
    } finally {
      setSchedSaving(false)
    }
  }

  const summaryByStudent = useMemo(() => {
    const map = new Map<string, DailyAttendanceSummary['rows'][number]>()
    for (const row of summary?.rows || []) {
      map.set(row.student_id, row)
    }
    return map
  }, [summary])

  const classCards = useMemo(() => {
    if (classes.length > 0) return classes
    const map = new Map<string, SchoolClassSummary>()
    for (const st of students) {
      const key = st.class_name || 'Noma’lum'
      const cur = map.get(key) || { class_name: key, students_count: 0 }
      cur.students_count += 1
      map.set(key, cur)
    }
    return Array.from(map.values()).sort((a, b) => a.class_name.localeCompare(b.class_name))
  }, [classes, students])

  const classStudents = useMemo(() => {
    if (!selectedClass) return []
    return students.filter((s) => s.class_name === selectedClass)
  }, [students, selectedClass])

  const classTeacher = useMemo(() => {
    if (!selectedClass) return null
    return (
      teachers.find(
        (t) => (t.class_name || '').trim().toLowerCase() === selectedClass.trim().toLowerCase(),
      ) || null
    )
  }, [teachers, selectedClass])

  return (
    <div className="space-y-5">
      {/* Breadcrumb & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {!hideBack && onBack && (
            <button onClick={onBack} className="btn-secondary !px-2.5 !py-1.5 text-xs">
              <ArrowLeft className="w-3.5 h-3.5" />
              Maktablar
            </button>
          )}
          <ChevronRight className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
          <button
            onClick={() => setSelectedClass(null)}
            className="text-sm font-semibold cursor-pointer hover:underline"
            style={{ color: selectedClass ? 'var(--text-secondary)' : 'var(--text-primary)' }}
          >
            {school.name}
          </button>
          {selectedClass && (
            <>
              <ChevronRight className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
              <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                {selectedClass} sinfi
              </span>
            </>
          )}
        </div>

        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="input-field !w-44 !py-1.5 !text-xs"
        />
      </div>

      {/* School Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Sinflar', val: classCards.length, icon: Users, color: '#6366f1' },
          { label: 'O‘quvchilar', val: students.length, icon: GraduationCap, color: '#0ea5e9' },
          { label: 'O‘qituvchilar', val: teachers.length, icon: UserCheck, color: '#8b5cf6' },
          {
            label: 'Bugungi davomat',
            val: `${summary?.attendance_rate ?? school.attendance_rate ?? 0}%`,
            icon: ClipboardCheck,
            color: '#10b981',
          },
        ].map((item) => {
          const Icon = item.icon
          return (
            <div key={item.label} className="surface-card px-4 py-3 flex items-center gap-3">
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                style={{ background: `${item.color}18`, color: item.color }}
              >
                <Icon className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-bold font-mono" style={{ color: 'var(--text-primary)' }}>
                  {item.val}
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {item.label}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Inner Tabs (when no class is open) */}
      {!selectedClass && (
        <div className="inline-flex p-1 rounded-xl surface-elevated">
          {[
            { key: 'classes' as const, label: 'Sinflar' },
            { key: 'teachers' as const, label: 'O‘qituvchilar' },
            { key: 'attendance' as const, label: 'Kunlik davomat' },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setInnerTab(t.key)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition"
              style={{
                background: innerTab === t.key ? 'var(--accent)' : 'transparent',
                color: innerTab === t.key ? '#fff' : 'var(--text-secondary)',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="surface-card p-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
          Ma’lumotlar yuklanmoqda...
        </div>
      ) : selectedClass ? (
        /* Class Drill-down: Homeroom Teacher + Students + Attendance */
        <div className="space-y-4">
          <div className="surface-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-[11px] uppercase tracking-wider font-medium" style={{ color: 'var(--text-muted)' }}>
                Sinf rahbari
              </div>
              {classTeacher ? (
                <div className="mt-1">
                  <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {classTeacher.full_name || `${classTeacher.first_name} ${classTeacher.last_name}`}
                  </div>
                  <div className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    {classTeacher.subject || 'Fan ko‘rsatilmagan'}
                    {classTeacher.phone_number ? ` · ${classTeacher.phone_number}` : ''}
                  </div>
                </div>
              ) : (
                <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                  Ushbu sinfga sinf rahbari biriktirilmagan
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              {canEditClassSettings && (
                <button onClick={openClassSettings} className="btn-primary !w-fit">
                  <Settings className="w-3.5 h-3.5" />
                  Sinf Sozlamalari
                </button>
              )}
              <button onClick={() => setSelectedClass(null)} className="btn-secondary !w-fit">
                <ArrowLeft className="w-3.5 h-3.5" />
                Sinflarga qaytish
              </button>
            </div>
          </div>

          {(() => {
            const sched = scheduleByClass.get(selectedClass.trim().toLowerCase())
            return (
              <div className="surface-card px-5 py-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
                <span style={{ color: 'var(--text-muted)' }}>
                  Smena:{' '}
                  <b style={{ color: 'var(--text-primary)' }}>
                    {sched?.shift_name || 'Standart'}
                  </b>
                </span>
                <span style={{ color: 'var(--text-muted)' }}>
                  Kirish vaqti:{' '}
                  <b className="font-mono text-emerald-500">
                    {sched?.school_start_time || 'Maktab standarti'}
                  </b>
                </span>
                <span style={{ color: 'var(--text-muted)' }}>
                  Chiqish vaqti:{' '}
                  <b className="font-mono text-sky-500">
                    {sched?.school_end_time || 'Maktab standarti'}
                  </b>
                </span>
                {sched && (
                  <span style={{ color: 'var(--text-muted)' }}>
                    Kechikish chegarasi:{' '}
                    <b className="font-mono" style={{ color: 'var(--text-primary)' }}>
                      {sched.late_threshold_minutes} daq.
                    </b>
                  </span>
                )}
              </div>
            )
          })()}

          <div className="surface-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead style={{ background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}>
                  <tr>
                    <th className="px-5 py-3 font-medium">O‘quvchi</th>
                    <th className="px-5 py-3 font-medium">Kod</th>
                    <th className="px-5 py-3 font-medium">Kirish</th>
                    <th className="px-5 py-3 font-medium">Chiqish</th>
                    <th className="px-5 py-3 font-medium">Holat</th>
                  </tr>
                </thead>
                <tbody>
                  {classStudents.map((st) => {
                    const row = summaryByStudent.get(st.id)
                    return (
                      <tr
                        key={st.id}
                        className="border-t"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <td className="px-5 py-3 font-medium" style={{ color: 'var(--text-primary)' }}>
                          {st.full_name || `${st.first_name} ${st.last_name}`}
                        </td>
                        <td className="px-5 py-3 font-mono" style={{ color: 'var(--text-secondary)' }}>
                          {st.student_code}
                        </td>
                        <td className="px-5 py-3 font-mono text-emerald-500">
                          {row?.entry_time ? row.entry_time.slice(11, 19) : '—'}
                        </td>
                        <td className="px-5 py-3 font-mono text-sky-500">
                          {row?.exit_time ? row.exit_time.slice(11, 19) : '—'}
                        </td>
                        <td className="px-5 py-3">
                          <StatusBadge status={row?.entry_status || 'ABSENT'} />
                        </td>
                      </tr>
                    )
                  })}
                  {classStudents.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                        Bu sinfda o‘quvchilar yo‘q
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : innerTab === 'classes' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {classCards.map((cls) => {
            const homeroom = teachers.find(
              (t) =>
                (t.class_name || '').trim().toLowerCase() === cls.class_name.trim().toLowerCase(),
            )
            return (
              <button
                key={cls.class_name}
                onClick={() => setSelectedClass(cls.class_name)}
                className="surface-card surface-card-hover p-5 text-left flex flex-col gap-3 cursor-pointer"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                    {cls.class_name} sinfi
                  </div>
                  <ChevronRight className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
                </div>
                <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  O‘quvchilar: <span className="font-semibold font-mono">{cls.students_count}</span> ta
                </div>
                <div
                  className="text-[11px] pt-2 border-t w-full truncate"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  Sinf rahbari:{' '}
                  {homeroom
                    ? homeroom.full_name || `${homeroom.first_name} ${homeroom.last_name}`
                    : 'Biriktirilmagan'}
                </div>
              </button>
            )
          })}
          {classCards.length === 0 && (
            <div className="surface-card p-10 text-center text-xs sm:col-span-2 lg:col-span-3" style={{ color: 'var(--text-muted)' }}>
              Bu maktabda hali sinflar mavjud emas
            </div>
          )}
        </div>
      ) : innerTab === 'teachers' ? (
        <div className="surface-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead style={{ background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}>
                <tr>
                  <th className="px-5 py-3 font-medium">F.I.Sh.</th>
                  <th className="px-5 py-3 font-medium">Fan</th>
                  <th className="px-5 py-3 font-medium">Sinf rahbari</th>
                  <th className="px-5 py-3 font-medium">Telefon</th>
                </tr>
              </thead>
              <tbody>
                {teachers.map((t) => (
                  <tr
                    key={t.id}
                    className="border-t"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <td className="px-5 py-3 font-medium" style={{ color: 'var(--text-primary)' }}>
                      {t.full_name || `${t.first_name} ${t.last_name}`}
                    </td>
                    <td className="px-5 py-3" style={{ color: 'var(--text-secondary)' }}>
                      {t.subject || '—'}
                    </td>
                    <td className="px-5 py-3" style={{ color: 'var(--text-secondary)' }}>
                      {t.class_name || '—'}
                    </td>
                    <td className="px-5 py-3 font-mono" style={{ color: 'var(--text-secondary)' }}>
                      {t.phone_number || '—'}
                    </td>
                  </tr>
                ))}
                {teachers.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-5 py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                      O‘qituvchilar qo‘shilmagan
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="surface-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead style={{ background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}>
                <tr>
                  <th className="px-5 py-3 font-medium">O‘quvchi</th>
                  <th className="px-5 py-3 font-medium">Sinf</th>
                  <th className="px-5 py-3 font-medium">Kirish</th>
                  <th className="px-5 py-3 font-medium">Chiqish</th>
                  <th className="px-5 py-3 font-medium">Holat</th>
                </tr>
              </thead>
              <tbody>
                {(summary?.rows || []).map((row) => (
                  <tr
                    key={row.student_id}
                    className="border-t"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <td className="px-5 py-3 font-medium" style={{ color: 'var(--text-primary)' }}>
                      {row.student_name}
                    </td>
                    <td className="px-5 py-3" style={{ color: 'var(--text-secondary)' }}>
                      {row.class_name}
                    </td>
                    <td className="px-5 py-3 font-mono text-emerald-500">
                      {row.entry_time ? row.entry_time.slice(11, 19) : '—'}
                    </td>
                    <td className="px-5 py-3 font-mono text-sky-500">
                      {row.exit_time ? row.exit_time.slice(11, 19) : '—'}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={row.entry_status} />
                    </td>
                  </tr>
                ))}
                {(!summary?.rows || summary.rows.length === 0) && (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                      Tanlangan sanada davomat yozuvlari yo‘q
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Class Settings Modal ("Sinf Sozlamalari") */}
      {settingsOpen && selectedClass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="surface-card w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Sinf Sozlamalari — {selectedClass}
                </h3>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  Ushbu sinf uchun kirish/chiqish vaqtini belgilang
                </p>
              </div>
              <button
                onClick={() => setSettingsOpen(false)}
                className="p-1 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={saveClassSettings} className="space-y-3">
              <div>
                <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Smena
                </label>
                <select
                  className="input-field"
                  value={schedForm.shift_name}
                  onChange={(e) => setSchedForm({ ...schedForm, shift_name: e.target.value })}
                >
                  <option value="1-smena">1-smena</option>
                  <option value="2-smena">2-smena</option>
                  <option value="3-smena">3-smena</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Kirish vaqti
                  </label>
                  <input
                    type="time"
                    required
                    className="input-field"
                    value={schedForm.school_start_time}
                    onChange={(e) =>
                      setSchedForm({ ...schedForm, school_start_time: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Chiqish vaqti
                  </label>
                  <input
                    type="time"
                    required
                    className="input-field"
                    value={schedForm.school_end_time}
                    onChange={(e) =>
                      setSchedForm({ ...schedForm, school_end_time: e.target.value })
                    }
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Kechikish chegarasi (daq.)
                </label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  className="input-field"
                  value={schedForm.late_threshold_minutes}
                  onChange={(e) =>
                    setSchedForm({
                      ...schedForm,
                      late_threshold_minutes: Number(e.target.value),
                    })
                  }
                />
              </div>
              {schedMsg && (
                <div className={`text-xs ${schedMsg.ok ? 'text-emerald-500' : 'text-rose-500'}`}>
                  {schedMsg.text}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="btn-secondary"
                >
                  Yopish
                </button>
                <button type="submit" disabled={schedSaving} className="btn-primary">
                  <Save className="w-4 h-4" />
                  {schedSaving ? 'Saqlanmoqda...' : 'Saqlash'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
