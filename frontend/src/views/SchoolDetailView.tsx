import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Plus,
  Save,
  Search,
  Settings,
  Trash2,
  UserPlus,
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

function parseClassKey(raw: string): { num: number; section: string; clean: string } {
  const clean = (raw || '').trim()
  const match = clean.match(/^(\d+)\s*[-\s]?\s*(.*)$/)
  if (!match) {
    return { num: Number.POSITIVE_INFINITY, section: clean.toLowerCase(), clean: clean.toLowerCase() }
  }
  const num = Number.parseInt(match[1], 10)
  const rest = match[2]
    .replace(/\bsinf(i)?\b/gi, '')
    .replace(/[-\s]+/g, '')
    .trim()
    .toLowerCase()
  return { num, section: rest, clean: clean.toLowerCase() }
}

function compareClassNames(a: string, b: string): number {
  const ka = parseClassKey(a)
  const kb = parseClassKey(b)
  if (ka.num !== kb.num) return ka.num - kb.num
  if (ka.section !== kb.section) return ka.section.localeCompare(kb.section, 'uz')
  return ka.clean.localeCompare(kb.clean, 'uz', { numeric: true })
}

interface SchoolDetailViewProps {
  school: School
  onBack?: () => void
  hideBack?: boolean
  canEditClassSettings?: boolean
}

export function SchoolDetailView({
  school,
  onBack,
  hideBack,
  canEditClassSettings = false,
}: SchoolDetailViewProps) {
  const [selectedClass, setSelectedClass] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [shiftFilter, setShiftFilter] = useState('')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    return localStorage.getItem('edugate_classes_view') === 'list' ? 'list' : 'grid'
  })
  const [date] = useState(() => new Date().toISOString().slice(0, 10))

  function switchViewMode(mode: 'grid' | 'list') {
    setViewMode(mode)
    localStorage.setItem('edugate_classes_view', mode)
  }
  const [loading, setLoading] = useState(true)

  const [classes, setClasses] = useState<SchoolClassSummary[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [teachers, setTeachers] = useState<Teacher[]>([])
  const [schedules, setSchedules] = useState<ClassSchedule[]>([])
  const [summary, setSummary] = useState<DailyAttendanceSummary | null>(null)

  // Add class modal ("+ Sinf qo'shish")
  const [addOpen, setAddOpen] = useState(false)
  const [addSaving, setAddSaving] = useState(false)
  const [addError, setAddError] = useState('')
  const [addForm, setAddForm] = useState({
    class_name: '',
    shift_name: '1-smena',
    school_start_time: '08:00',
    school_end_time: '13:00',
    late_threshold_minutes: 15,
  })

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

  // Add student inside class modal
  const [studentModalOpen, setStudentModalOpen] = useState(false)
  const [studentSaving, setStudentSaving] = useState(false)
  const [studentError, setStudentError] = useState('')
  const [studentForm, setStudentForm] = useState({
    first_name: '',
    last_name: '',
    student_code: '',
    gender: 'M',
  })

  // Assign homeroom teacher modal (pick existing teacher, or create new if needed)
  const [teacherModalOpen, setTeacherModalOpen] = useState(false)
  const [teacherMode, setTeacherMode] = useState<'select' | 'create'>('select')
  const [selectedTeacherId, setSelectedTeacherId] = useState('')
  const [teacherSaving, setTeacherSaving] = useState(false)
  const [teacherError, setTeacherError] = useState('')
  const [teacherForm, setTeacherForm] = useState({
    first_name: '',
    last_name: '',
    subject: '',
    phone_number: '',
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

  const summaryByStudent = useMemo(() => {
    const map = new Map<string, DailyAttendanceSummary['rows'][number]>()
    for (const row of summary?.rows || []) {
      map.set(row.student_id, row)
    }
    return map
  }, [summary])

  const scheduleByClass = useMemo(() => {
    const map = new Map<string, ClassSchedule>()
    for (const s of schedules) {
      map.set(s.class_name.trim().toLowerCase(), s)
    }
    return map
  }, [schedules])

  // Merge classes derived from API, students, AND class_schedules
  const classCards = useMemo(() => {
    const map = new Map<string, SchoolClassSummary>()
    for (const cls of classes) {
      map.set(cls.class_name.trim().toLowerCase(), { ...cls })
    }
    for (const st of students) {
      const name = (st.class_name || '').trim()
      if (!name) continue
      const key = name.toLowerCase()
      if (!map.has(key)) {
        map.set(key, { class_name: name, students_count: 1 })
      }
    }
    for (const sch of schedules) {
      const name = sch.class_name.trim()
      const key = name.toLowerCase()
      if (!map.has(key)) {
        map.set(key, { class_name: name, students_count: 0 })
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      compareClassNames(a.class_name, b.class_name),
    )
  }, [classes, students, schedules])

  const filteredClassCards = useMemo(() => {
    const q = search.trim().toLowerCase()
    return classCards.filter((cls) => {
      const sched = scheduleByClass.get(cls.class_name.trim().toLowerCase())
      const matchesQuery = !q || cls.class_name.toLowerCase().includes(q)
      const matchesShift =
        !shiftFilter || (sched?.shift_name || '1-smena') === shiftFilter
      return matchesQuery && matchesShift
    })
  }, [classCards, search, shiftFilter, scheduleByClass])

  const classStudents = useMemo(() => {
    if (!selectedClass) return []
    return students.filter(
      (s) => s.class_name.trim().toLowerCase() === selectedClass.trim().toLowerCase(),
    )
  }, [students, selectedClass])

  const classTeacher = useMemo(() => {
    if (!selectedClass) return null
    return (
      teachers.find(
        (t) => (t.class_name || '').trim().toLowerCase() === selectedClass.trim().toLowerCase(),
      ) || null
    )
  }, [teachers, selectedClass])

  async function handleAddClass(e: FormEvent) {
    e.preventDefault()
    if (!addForm.class_name.trim()) return
    setAddSaving(true)
    setAddError('')
    try {
      const saved = await api.upsertClassSchedule({
        ...addForm,
        class_name: addForm.class_name.trim(),
      })
      setSchedules((prev) => {
        const rest = prev.filter(
          (r) => r.class_name.trim().toLowerCase() !== saved.class_name.trim().toLowerCase(),
        )
        return [...rest, saved]
      })
      setAddForm((prev) => ({ ...prev, class_name: '' }))
      setAddOpen(false)
      setSelectedClass(saved.class_name)
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Sinf qo‘shishda xatolik')
    } finally {
      setAddSaving(false)
    }
  }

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

  async function handleAddStudentInClass(e: FormEvent) {
    e.preventDefault()
    if (!selectedClass) return
    setStudentSaving(true)
    setStudentError('')
    try {
      const created = await api.createStudent({
        first_name: studentForm.first_name.trim(),
        last_name: studentForm.last_name.trim(),
        student_code: studentForm.student_code.trim(),
        class_name: selectedClass,
        gender: studentForm.gender,
      })
      setStudents((prev) => [created, ...prev])
      setStudentForm({ first_name: '', last_name: '', student_code: '', gender: 'M' })
      setStudentModalOpen(false)
    } catch (err) {
      setStudentError(err instanceof Error ? err.message : 'O‘quvchi qo‘shishda xatolik')
    } finally {
      setStudentSaving(false)
    }
  }

  async function handleDeleteStudentInClass(st: Student) {
    if (!confirm(`${st.first_name} ${st.last_name} ni o‘chirishni tasdiqlaysizmi?`)) return
    try {
      await api.deleteStudent(st.id)
      setStudents((prev) => prev.filter((s) => s.id !== st.id))
    } catch (err) {
      alert(err instanceof Error ? err.message : 'O‘chirishda xatolik')
    }
  }

  async function handleAssignExistingTeacher(e: FormEvent) {
    e.preventDefault()
    if (!selectedClass || !selectedTeacherId) return
    setTeacherSaving(true)
    setTeacherError('')
    try {
      // Unassign previous homeroom teacher of this class if different
      if (classTeacher && classTeacher.id !== selectedTeacherId) {
        await api.updateTeacher(classTeacher.id, { class_name: null })
      }
      const updated = await api.updateTeacher(selectedTeacherId, {
        class_name: selectedClass,
      })
      setTeachers((prev) =>
        prev.map((t) => {
          if (t.id === updated.id) return updated
          if (classTeacher && t.id === classTeacher.id) return { ...t, class_name: null }
          return t
        }),
      )
      setTeacherModalOpen(false)
    } catch (err) {
      setTeacherError(err instanceof Error ? err.message : 'Biriktirishda xatolik')
    } finally {
      setTeacherSaving(false)
    }
  }

  async function handleAddTeacherInClass(e: FormEvent) {
    e.preventDefault()
    if (!selectedClass) return
    setTeacherSaving(true)
    setTeacherError('')
    try {
      if (classTeacher) {
        await api.updateTeacher(classTeacher.id, { class_name: null })
      }
      const created = await api.createTeacher({
        first_name: teacherForm.first_name.trim(),
        last_name: teacherForm.last_name.trim(),
        subject: teacherForm.subject.trim() || undefined,
        phone_number: teacherForm.phone_number.trim() || undefined,
        class_name: selectedClass,
      })
      setTeachers((prev) => [
        created,
        ...prev.map((t) =>
          classTeacher && t.id === classTeacher.id ? { ...t, class_name: null } : t,
        ),
      ])
      setTeacherForm({ first_name: '', last_name: '', subject: '', phone_number: '' })
      setTeacherModalOpen(false)
    } catch (err) {
      setTeacherError(err instanceof Error ? err.message : 'Sinf rahbari qo‘shishda xatolik')
    } finally {
      setTeacherSaving(false)
    }
  }

  // Class detail view (inside a selected class)
  if (selectedClass) {
    const sched = scheduleByClass.get(selectedClass.trim().toLowerCase())
    return (
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            {!hideBack && onBack && (
              <button onClick={onBack} className="btn-secondary !px-2.5 !py-1.5 text-xs">
                <ArrowLeft className="w-3.5 h-3.5" />
                Maktablar
              </button>
            )}
            <button
              onClick={() => setSelectedClass(null)}
              className="btn-secondary !px-2.5 !py-1.5 text-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Sinflar
            </button>
            <ChevronRight className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
            <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              {selectedClass} sinfi
            </span>
          </div>

          {canEditClassSettings && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => {
                  setStudentError('')
                  setStudentModalOpen(true)
                }}
                className="btn-primary !w-fit"
              >
                <UserPlus className="w-3.5 h-3.5" />
                O‘quvchi qo‘shish
              </button>
              <button
                onClick={() => {
                  setTeacherError('')
                  setTeacherMode(teachers.length > 0 ? 'select' : 'create')
                  setSelectedTeacherId(classTeacher?.id || teachers[0]?.id || '')
                  setTeacherModalOpen(true)
                }}
                className="btn-secondary !w-fit"
              >
                <Plus className="w-3.5 h-3.5" />
                {classTeacher ? 'Rahbarni almashtirish' : 'Sinf rahbari'}
              </button>
              <button onClick={openClassSettings} className="btn-secondary !w-fit">
                <Settings className="w-3.5 h-3.5" />
                Sinf Sozlamalari
              </button>
            </div>
          )}
        </div>

        <div className="surface-card px-5 py-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
          <span style={{ color: 'var(--text-muted)' }}>
            Sinf rahbari:{' '}
            <b style={{ color: 'var(--text-primary)' }}>
              {classTeacher
                ? classTeacher.full_name || `${classTeacher.first_name} ${classTeacher.last_name}`
                : 'Biriktirilmagan'}
            </b>
          </span>
          <span style={{ color: 'var(--text-muted)' }}>
            Smena:{' '}
            <b style={{ color: 'var(--text-primary)' }}>{sched?.shift_name || '1-smena'}</b>
          </span>
          <span style={{ color: 'var(--text-muted)' }}>
            Kirish:{' '}
            <b className="font-mono text-emerald-500">
              {sched?.school_start_time || 'Standart'}
            </b>
          </span>
          <span style={{ color: 'var(--text-muted)' }}>
            Chiqish:{' '}
            <b className="font-mono text-sky-500">{sched?.school_end_time || 'Standart'}</b>
          </span>
        </div>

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
                  {canEditClassSettings && (
                    <th className="px-5 py-3 font-medium text-right">Amal</th>
                  )}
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
                      {canEditClassSettings && (
                        <td className="px-5 py-3 text-right">
                          <button
                            onClick={() => handleDeleteStudentInClass(st)}
                            className="p-1.5 rounded-lg hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                            style={{ color: 'var(--text-muted)' }}
                            title="O‘chirish"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  )
                })}
                {classStudents.length === 0 && (
                  <tr>
                    <td
                      colSpan={canEditClassSettings ? 6 : 5}
                      className="px-5 py-10 text-center"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Bu sinfda hali o‘quvchilar yo‘q
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Class Settings Modal ("Sinf Sozlamalari") */}
        {settingsOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="surface-card w-full max-w-md p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Sinf Sozlamalari — {selectedClass}
                  </h3>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    Kirish va chiqish vaqtini belgilang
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
                <select
                  className="input-field"
                  value={schedForm.shift_name}
                  onChange={(e) => setSchedForm({ ...schedForm, shift_name: e.target.value })}
                >
                  <option value="1-smena">1-smena</option>
                  <option value="2-smena">2-smena</option>
                  <option value="3-smena">3-smena</option>
                </select>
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

        {/* Add Student Modal (inside class) */}
        {studentModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="surface-card w-full max-w-md p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                    O‘quvchi qo‘shish — {selectedClass}
                  </h3>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    O‘quvchi avtomatik shu sinfga biriktiriladi
                  </p>
                </div>
                <button
                  onClick={() => setStudentModalOpen(false)}
                  className="p-1 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleAddStudentInClass} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <input
                    className="input-field"
                    placeholder="Ism"
                    required
                    value={studentForm.first_name}
                    onChange={(e) =>
                      setStudentForm({ ...studentForm, first_name: e.target.value })
                    }
                  />
                  <input
                    className="input-field"
                    placeholder="Familiya"
                    required
                    value={studentForm.last_name}
                    onChange={(e) =>
                      setStudentForm({ ...studentForm, last_name: e.target.value })
                    }
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    className="input-field"
                    placeholder="O‘quvchi kodi (S-001)"
                    required
                    value={studentForm.student_code}
                    onChange={(e) =>
                      setStudentForm({ ...studentForm, student_code: e.target.value })
                    }
                  />
                  <select
                    className="input-field"
                    value={studentForm.gender}
                    onChange={(e) => setStudentForm({ ...studentForm, gender: e.target.value })}
                  >
                    <option value="M">O‘g‘il bola</option>
                    <option value="F">Qiz bola</option>
                  </select>
                </div>
                {studentError && <div className="text-xs text-rose-500">{studentError}</div>}
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setStudentModalOpen(false)}
                    className="btn-secondary"
                  >
                    Bekor qilish
                  </button>
                  <button type="submit" disabled={studentSaving} className="btn-primary">
                    <UserPlus className="w-4 h-4" />
                    {studentSaving ? 'Qo‘shilmoqda...' : 'Qo‘shish'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Assign Homeroom Teacher Modal (pick existing teacher or create new) */}
        {teacherModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="surface-card w-full max-w-md p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Sinf rahbari — {selectedClass}
                  </h3>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    Mavjud o‘qituvchini tanlang yoki yangisini qo‘shing
                  </p>
                </div>
                <button
                  onClick={() => setTeacherModalOpen(false)}
                  className="p-1 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="inline-flex p-1 rounded-xl surface-elevated w-full">
                <button
                  type="button"
                  onClick={() => setTeacherMode('select')}
                  className="flex-1 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition"
                  style={{
                    background: teacherMode === 'select' ? 'var(--accent)' : 'transparent',
                    color: teacherMode === 'select' ? '#fff' : 'var(--text-secondary)',
                  }}
                >
                  Mavjud o‘qituvchi
                </button>
                <button
                  type="button"
                  onClick={() => setTeacherMode('create')}
                  className="flex-1 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition"
                  style={{
                    background: teacherMode === 'create' ? 'var(--accent)' : 'transparent',
                    color: teacherMode === 'create' ? '#fff' : 'var(--text-secondary)',
                  }}
                >
                  Yangi o‘qituvchi
                </button>
              </div>

              {teacherMode === 'select' ? (
                <form onSubmit={handleAssignExistingTeacher} className="space-y-3">
                  {teachers.length > 0 ? (
                    <select
                      className="input-field"
                      required
                      value={selectedTeacherId}
                      onChange={(e) => setSelectedTeacherId(e.target.value)}
                    >
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.full_name || `${t.first_name} ${t.last_name}`}
                          {t.subject ? ` — ${t.subject}` : ''}
                          {t.class_name && t.class_name !== selectedClass
                            ? ` (hozir: ${t.class_name})`
                            : ''}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-xs py-2" style={{ color: 'var(--text-muted)' }}>
                      Maktabda hali o‘qituvchilar yo‘q. Avval <b>Yangi o‘qituvchi</b> bo‘limidan
                      qo‘shing.
                    </p>
                  )}
                  {teacherError && <div className="text-xs text-rose-500">{teacherError}</div>}
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setTeacherModalOpen(false)}
                      className="btn-secondary"
                    >
                      Bekor qilish
                    </button>
                    <button
                      type="submit"
                      disabled={teacherSaving || teachers.length === 0}
                      className="btn-primary"
                    >
                      <Save className="w-4 h-4" />
                      {teacherSaving ? 'Saqlanmoqda...' : 'Tayinlash'}
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleAddTeacherInClass} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      className="input-field"
                      placeholder="Ism"
                      required
                      value={teacherForm.first_name}
                      onChange={(e) =>
                        setTeacherForm({ ...teacherForm, first_name: e.target.value })
                      }
                    />
                    <input
                      className="input-field"
                      placeholder="Familiya"
                      required
                      value={teacherForm.last_name}
                      onChange={(e) =>
                        setTeacherForm({ ...teacherForm, last_name: e.target.value })
                      }
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      className="input-field"
                      placeholder="Fan (Matematika)"
                      value={teacherForm.subject}
                      onChange={(e) =>
                        setTeacherForm({ ...teacherForm, subject: e.target.value })
                      }
                    />
                    <input
                      className="input-field"
                      placeholder="Telefon (+998...)"
                      value={teacherForm.phone_number}
                      onChange={(e) =>
                        setTeacherForm({ ...teacherForm, phone_number: e.target.value })
                      }
                    />
                  </div>
                  {teacherError && <div className="text-xs text-rose-500">{teacherError}</div>}
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setTeacherModalOpen(false)}
                      className="btn-secondary"
                    >
                      Bekor qilish
                    </button>
                    <button type="submit" disabled={teacherSaving} className="btn-primary">
                      <Save className="w-4 h-4" />
                      {teacherSaving ? 'Saqlanmoqda...' : 'Qo‘shish va biriktirish'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    )
  }

  // Minimalist Classes List: Search + Filter + Add Class + Class Cards ONLY
  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
          {!hideBack && onBack && (
            <button onClick={onBack} className="btn-secondary !px-2.5 !py-2 shrink-0">
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="relative flex-1 max-w-xs">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              className="input-field !pl-9"
              placeholder="Sinf qidirish..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="input-field !w-36 shrink-0"
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value)}
          >
            <option value="">Barcha smena</option>
            <option value="1-smena">1-smena</option>
            <option value="2-smena">2-smena</option>
            <option value="3-smena">3-smena</option>
          </select>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {/* Animated Grid / List Segmented Toggle */}
          <div
            className="relative inline-grid grid-cols-2 p-1 rounded-xl border"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <span
              className="absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-lg transition-transform duration-200 ease-out pointer-events-none"
              style={{
                background: 'var(--accent)',
                transform: viewMode === 'grid' ? 'translateX(4px)' : 'translateX(calc(100% + 4px))',
              }}
            />
            <button
              type="button"
              onClick={() => switchViewMode('grid')}
              title="Karta ko‘rinishi"
              className="relative z-10 flex items-center justify-center w-8 h-7 rounded-lg cursor-pointer transition-colors"
              style={{ color: viewMode === 'grid' ? '#fff' : 'var(--text-muted)' }}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => switchViewMode('list')}
              title="Tekis ro‘yxat ko‘rinishi"
              className="relative z-10 flex items-center justify-center w-8 h-7 rounded-lg cursor-pointer transition-colors"
              style={{ color: viewMode === 'list' ? '#fff' : 'var(--text-muted)' }}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>

          {canEditClassSettings && (
            <button onClick={() => setAddOpen(true)} className="btn-primary !w-fit shrink-0">
              <Plus className="w-4 h-4" />
              Sinf qo‘shish
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="surface-card p-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
          Yuklanmoqda...
        </div>
      ) : filteredClassCards.length === 0 ? (
        <div
          className="surface-card p-10 text-center text-xs view-animate"
          style={{ color: 'var(--text-muted)' }}
        >
          Sinflar topilmadi
        </div>
      ) : viewMode === 'grid' ? (
        <div
          key="grid"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 view-animate"
        >
          {filteredClassCards.map((cls) => {
            const sched = scheduleByClass.get(cls.class_name.trim().toLowerCase())
            const homeroom = teachers.find(
              (t) =>
                (t.class_name || '').trim().toLowerCase() === cls.class_name.trim().toLowerCase(),
            )
            return (
              <button
                key={cls.class_name}
                onClick={() => setSelectedClass(cls.class_name)}
                className="surface-card surface-card-hover p-4 text-left flex flex-col gap-2.5 cursor-pointer"
              >
                <div className="flex items-center justify-between w-full gap-2">
                  <span className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                    {cls.class_name}
                  </span>
                  <span
                    className="text-[10px] font-medium px-2 py-0.5 rounded-full"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    {sched?.shift_name || '1-smena'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-secondary)' }}>
                  <span>{cls.students_count} o‘quvchi</span>
                  <span className="font-mono text-[11px]">
                    {sched ? `${sched.school_start_time}–${sched.school_end_time}` : '08:00'}
                  </span>
                </div>
                <div
                  className="text-[11px] truncate pt-2 border-t w-full"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  {homeroom
                    ? homeroom.full_name || `${homeroom.first_name} ${homeroom.last_name}`
                    : 'Sinf rahbari yo‘q'}
                </div>
              </button>
            )
          })}
        </div>
      ) : (
        <div key="list" className="surface-card overflow-hidden view-animate">
          <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {filteredClassCards.map((cls) => {
              const sched = scheduleByClass.get(cls.class_name.trim().toLowerCase())
              const homeroom = teachers.find(
                (t) =>
                  (t.class_name || '').trim().toLowerCase() ===
                  cls.class_name.trim().toLowerCase(),
              )
              return (
                <button
                  key={cls.class_name}
                  onClick={() => setSelectedClass(cls.class_name)}
                  className="w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left cursor-pointer transition-colors hover:bg-indigo-500/5"
                >
                  <div className="flex items-center gap-4 min-w-0 flex-1">
                    <span
                      className="text-sm font-bold w-16 shrink-0"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {cls.class_name}
                    </span>
                    <span
                      className="text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0"
                      style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      {sched?.shift_name || '1-smena'}
                    </span>
                    <span
                      className="text-xs truncate hidden sm:inline"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {homeroom
                        ? homeroom.full_name || `${homeroom.first_name} ${homeroom.last_name}`
                        : 'Sinf rahbari yo‘q'}
                    </span>
                  </div>
                  <div className="flex items-center gap-5 shrink-0">
                    <span className="text-xs hidden md:inline" style={{ color: 'var(--text-secondary)' }}>
                      {cls.students_count} o‘quvchi
                    </span>
                    <span className="text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
                      {sched ? `${sched.school_start_time}–${sched.school_end_time}` : '08:00'}
                    </span>
                    <ChevronRight className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Add Class Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="surface-card w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                Yangi sinf qo‘shish
              </h3>
              <button
                onClick={() => setAddOpen(false)}
                className="p-1 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddClass} className="space-y-3">
              <div>
                <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Sinf nomi
                </label>
                <input
                  className="input-field"
                  placeholder="Masalan: 7-A"
                  required
                  value={addForm.class_name}
                  onChange={(e) => setAddForm({ ...addForm, class_name: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Smena
                </label>
                <select
                  className="input-field"
                  value={addForm.shift_name}
                  onChange={(e) => setAddForm({ ...addForm, shift_name: e.target.value })}
                >
                  <option value="1-smena">1-smena</option>
                  <option value="2-smena">2-smena</option>
                  <option value="3-smena">3-smena</option>
                </select>
              </div>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Sinf yaratilgach, uning ichidagi <b>Sinf Sozlamalari</b> tugmasidan aniq kirish va
                chiqish vaqtini belgilashingiz mumkin.
              </p>
              {addError && <div className="text-xs text-rose-500">{addError}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="btn-secondary"
                >
                  Bekor qilish
                </button>
                <button type="submit" disabled={addSaving} className="btn-primary">
                  <Plus className="w-4 h-4" />
                  {addSaving ? 'Qo‘shilmoqda...' : 'Qo‘shish'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
