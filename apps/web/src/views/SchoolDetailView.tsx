import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  ArrowRightLeft,
  Camera,
  Check,
  ChevronRight,
  Copy,
  Download,
  LayoutGrid,
  List,
  Plus,
  Save,
  Search,
  Settings,
  Trash2,
  Upload,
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
import { SchoolCamerasPanel } from '../components/SchoolCamerasPanel'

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

function generateLogin(className: string): string {
  const slug = className
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 8) || 'sinf'
  const rand = Math.floor(100 + Math.random() * 900)
  return `sinf_${slug}_${rand}`
}

function generatePassword(length = 10): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
  let out = ''
  for (let i = 0; i < length; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)]
  }
  return out
}

interface SchoolDetailViewProps {
  school: School
  onBack?: () => void
  hideBack?: boolean
  canEditClassSettings?: boolean
}

type SubPage =
  | 'none'
  | 'add_class'
  | 'class_settings'
  | 'add_student'
  | 'assign_teacher'
  | 'transfer_student'
  | 'import_csv'
  | 'capture_face'
  | 'cameras'

export function SchoolDetailView({
  school,
  onBack,
  hideBack,
  canEditClassSettings = false,
}: SchoolDetailViewProps) {
  const [selectedClass, setSelectedClass] = useState<string | null>(null)
  const [subPage, setSubPage] = useState<SubPage>('none')
  const [search, setSearch] = useState('')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    return localStorage.getItem('edugate_classes_view') === 'list' ? 'list' : 'grid'
  })
  const [date] = useState(() => new Date().toISOString().slice(0, 10))
  const [loading, setLoading] = useState(true)

  const [classes, setClasses] = useState<SchoolClassSummary[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [teachers, setTeachers] = useState<Teacher[]>([])
  const [schedules, setSchedules] = useState<ClassSchedule[]>([])
  const [summary, setSummary] = useState<DailyAttendanceSummary | null>(null)

  // Add class state (random /teacher Login & Password generated silently on submit)
  const [addSaving, setAddSaving] = useState(false)
  const [addError, setAddError] = useState('')
  const [addClassName, setAddClassName] = useState('')

  // Transfer student state
  const [transferStudent, setTransferStudent] = useState<Student | null>(null)
  const [targetClassName, setTargetClassName] = useState('')
  const [transferSaving, setTransferSaving] = useState(false)
  const [transferError, setTransferError] = useState('')

  // CSV import state
  const [csvFile, setCsvFile] = useState<File | null>(null)
  const [csvUploading, setCsvUploading] = useState(false)
  const [csvResult, setCsvResult] = useState<{
    ok: boolean
    text: string
    errors?: string[]
  } | null>(null)

  // Browser webcam Face ID capture state
  const [faceStudent, setFaceStudent] = useState<Student | null>(null)
  const [camError, setCamError] = useState('')
  const [camSaving, setCamSaving] = useState(false)
  const [camMsg, setCamMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  // Floating toast notification after creating class
  const [createdToast, setCreatedToast] = useState<{
    className: string
    username: string
    password: string
  } | null>(null)
  const [copiedToast, setCopiedToast] = useState(false)

  // Class settings state
  const [schedSaving, setSchedSaving] = useState(false)
  const [schedMsg, setSchedMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [schedForm, setSchedForm] = useState({
    school_start_time: '08:00',
    school_end_time: '13:00',
    late_threshold_minutes: 15,
  })

  // Add student state
  const [studentSaving, setStudentSaving] = useState(false)
  const [studentError, setStudentError] = useState('')
  const [studentForm, setStudentForm] = useState({
    first_name: '',
    last_name: '',
    student_code: '',
    gender: 'M',
  })
  const [studentPhotoBase64, setStudentPhotoBase64] = useState<string>('')
  const [addCamOpen, setAddCamOpen] = useState(false)
  const [addCamError, setAddCamError] = useState('')
  const addVideoRef = useRef<HTMLVideoElement | null>(null)
  const addStreamRef = useRef<MediaStream | null>(null)

  function stopAddCamera() {
    if (addStreamRef.current) {
      addStreamRef.current.getTracks().forEach((tr) => tr.stop())
      addStreamRef.current = null
    }
    setAddCamOpen(false)
  }

  async function startAddCamera() {
    setAddCamError('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } })
      addStreamRef.current = stream
      setAddCamOpen(true)
      setTimeout(() => {
        if (addVideoRef.current) {
          addVideoRef.current.srcObject = stream
          void addVideoRef.current.play()
        }
      }, 50)
    } catch {
      setAddCamError('Kameraga ruxsat berilmadi yoki kamera topilmadi.')
    }
  }

  function captureFromAddCamera() {
    const video = addVideoRef.current
    if (!video || !video.videoWidth) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    setStudentPhotoBase64(canvas.toDataURL('image/jpeg', 0.9))
    stopAddCamera()
  }

  useEffect(() => {
    if (subPage !== 'add_student') {
      stopAddCamera()
    }
    return () => {
      if (addStreamRef.current) {
        addStreamRef.current.getTracks().forEach((tr) => tr.stop())
        addStreamRef.current = null
      }
    }
  }, [subPage])

  // Assign homeroom teacher state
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

  function switchViewMode(mode: 'grid' | 'list') {
    setViewMode(mode)
    localStorage.setItem('edugate_classes_view', mode)
  }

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
    return classCards.filter((cls) => !q || cls.class_name.toLowerCase().includes(q))
  }, [classCards, search])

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
    if (!addClassName.trim()) return
    const cleanName = addClassName.trim()
    const cleanLogin = generateLogin(cleanName)
    const cleanPassword = generatePassword(10)

    setAddSaving(true)
    setAddError('')
    try {
      const saved = await api.upsertClassSchedule({
        class_name: cleanName,
        shift_name: 'custom',
        school_start_time: '08:00',
        school_end_time: '13:00',
        late_threshold_minutes: 15,
      })

      const createdTeacher = await api.createTeacher({
        first_name: cleanName,
        last_name: 'Sinf rahbari',
        class_name: saved.class_name,
      })
      await api.saveTeacherAccount(createdTeacher.id, {
        username: cleanLogin,
        password: cleanPassword,
        is_active: true,
      })
      setTeachers((prev) => [createdTeacher, ...prev])

      setSchedules((prev) => {
        const rest = prev.filter(
          (r) => r.class_name.trim().toLowerCase() !== saved.class_name.trim().toLowerCase(),
        )
        return [...rest, saved]
      })
      setCreatedToast({
        className: saved.class_name,
        username: cleanLogin,
        password: cleanPassword,
      })
      setCopiedToast(false)
      setAddClassName('')
      setSelectedClass(null)
      setSubPage('none')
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
      school_start_time: existing?.school_start_time || '08:00',
      school_end_time: existing?.school_end_time || '13:00',
      late_threshold_minutes: existing?.late_threshold_minutes ?? 15,
    })
    setSchedMsg(null)
    setSubPage('class_settings')
  }

  async function saveClassSettings(e: FormEvent) {
    e.preventDefault()
    if (!selectedClass) return
    setSchedSaving(true)
    setSchedMsg(null)
    try {
      const saved = await api.upsertClassSchedule({
        class_name: selectedClass,
        shift_name: 'custom',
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

  async function handleDeleteEmptyClass() {
    if (!selectedClass) return
    if (classStudents.length > 0) {
      setSchedMsg({
        ok: false,
        text: `Bu sinfda ${classStudents.length} ta faol o‘quvchi bor. Avval ularni boshqa sinfga ko‘chiring yoki arxivlang.`,
      })
      return
    }
    if (!confirm(`"${selectedClass}" bo‘sh sinfini butunlay o‘chirishni tasdiqlaysizmi?`)) return
    const sched = scheduleByClass.get(selectedClass.trim().toLowerCase())
    setSchedSaving(true)
    setSchedMsg(null)
    try {
      if (sched) {
        await api.deleteClassSchedule(sched.id)
        setSchedules((prev) => prev.filter((r) => r.id !== sched.id))
      }
      setSelectedClass(null)
      setSubPage('none')
    } catch (err) {
      setSchedMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Sinfni o‘chirishda xatolik',
      })
    } finally {
      setSchedSaving(false)
    }
  }

  async function handleArchiveClassFaces() {
    if (!selectedClass) return
    if (
      !confirm(
        `"${selectedClass}" sinfidagi barcha o‘quvchilarning Face ID yuz ma’lumotlarini o‘chirib, arxiv holatiga tayyorlashni tasdiqlaysizmi? (Davomat tarixi saqlanadi)`,
      )
    )
      return
    setSchedSaving(true)
    setSchedMsg(null)
    try {
      await Promise.all(
        classStudents
          .filter((s) => s.has_face_encoding || s.face_encoding)
          .map((s) => api.deleteFaceEncoding(s.id).catch(() => {})),
      )
      setStudents((prev) =>
        prev.map((s) =>
          s.class_name.trim().toLowerCase() === selectedClass.trim().toLowerCase()
            ? { ...s, face_encoding: null, has_face_encoding: false }
            : s,
        ),
      )
      setSchedMsg({
        ok: true,
        text: 'Face ID ma’lumotlari xavfsiz o‘chirildi. Davomat tarixi arxivda saqlanmoqda.',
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
      const autoCode = `ST-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`
      const created = await api.createStudent({
        first_name: studentForm.first_name.trim(),
        last_name: studentForm.last_name.trim(),
        student_code: autoCode,
        class_name: selectedClass,
        gender: studentForm.gender,
      })
      let finalStudent = created
      if (studentPhotoBase64) {
        try {
          const uploaded = await api.uploadStudentPhotoBase64(created.id, studentPhotoBase64)
          finalStudent = {
            ...created,
            photo_path: uploaded.photo_path,
            has_face_encoding: uploaded.has_face_encoding,
          }
        } catch (photoErr) {
          setStudentError(
            photoErr instanceof Error
              ? `O‘quvchi qo‘shildi, lekin rasm yuklanmadi: ${photoErr.message}`
              : 'O‘quvchi qo‘shildi, lekin rasm yuklanmadi.',
          )
        }
      }
      stopAddCamera()
      setStudents((prev) => [finalStudent, ...prev])
      setStudentForm({ first_name: '', last_name: '', student_code: '', gender: 'M' })
      setStudentPhotoBase64('')
      setSubPage('none')
    } catch (err) {
      setStudentError(err instanceof Error ? err.message : 'O‘quvchi qo‘shishda xatolik')
    } finally {
      setStudentSaving(false)
    }
  }

  useEffect(() => {
    if (subPage !== 'capture_face') {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop())
        streamRef.current = null
      }
      return
    }
    let cancelled = false
    setCamError('')
    setCamMsg(null)
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 } })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop())
          return
        }
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
        }
      })
      .catch(() => {
        setCamError('Brauzer kamerasini ochib bo‘lmadi. Kamera ruxsatini tekshiring.')
      })
    return () => {
      cancelled = true
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop())
        streamRef.current = null
      }
    }
  }, [subPage])

  async function handleCaptureAndSaveFace() {
    if (!faceStudent || !videoRef.current) return
    const video = videoRef.current
    if (!video.videoWidth || !video.videoHeight) {
      setCamMsg({ ok: false, text: 'Kamera tasviri hali tayyor emas.' })
      return
    }
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88)

    setCamSaving(true)
    setCamMsg(null)
    try {
      const res = await api.uploadStudentPhotoBase64(faceStudent.id, dataUrl)
      setStudents((prev) =>
        prev.map((s) =>
          s.id === faceStudent.id
            ? { ...s, photo_path: res.photo_path, has_face_encoding: true }
            : s,
        ),
      )
      setCamMsg({ ok: true, text: 'Yuz rasmi va Face ID muvaffaqiyatli saqlandi.' })
    } catch (err) {
      setCamMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Saqlashda xatolik',
      })
    } finally {
      setCamSaving(false)
    }
  }

  function downloadSampleCsv() {
    const sample =
      'first_name,last_name,class_name,student_code,gender,pinfl\n' +
      'Aziz,Sobirov,7-A,S7A-001,M,51205121234567\n' +
      'Madina,Karimova,7-A,S7A-002,F,61408121234568\n'
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'edugate-oquvchilar-namuna.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  async function handleImportCsv(e: FormEvent) {
    e.preventDefault()
    if (!csvFile) return
    setCsvUploading(true)
    setCsvResult(null)
    try {
      const res = await api.importStudentsCsv(csvFile)
      const [cls, stu] = await Promise.all([
        api.getSchoolClasses(school.id).catch(() => []),
        api.getStudents(school.id).catch(() => []),
      ])
      setClasses(Array.isArray(cls) ? cls : [])
      setStudents(Array.isArray(stu) ? stu : [])
      setCsvResult({
        ok: true,
        text: `Tayyor: ${res.created} ta o‘quvchi qo‘shildi, ${res.skipped} ta o‘tkazib yuborildi.`,
        errors: res.errors,
      })
      setCsvFile(null)
    } catch (err) {
      setCsvResult({
        ok: false,
        text: err instanceof Error ? err.message : 'Import xatoligi',
      })
    } finally {
      setCsvUploading(false)
    }
  }

  async function handleTransferStudent(e: FormEvent) {
    e.preventDefault()
    if (!transferStudent || !targetClassName.trim()) return
    const nextClass = targetClassName.trim()
    setTransferSaving(true)
    setTransferError('')
    try {
      await api.updateStudent(transferStudent.id, { class_name: nextClass })
      setStudents((prev) =>
        prev.map((s) =>
          s.id === transferStudent.id ? { ...s, class_name: nextClass } : s,
        ),
      )
      setTransferStudent(null)
      setTargetClassName('')
      setSubPage('none')
    } catch (err) {
      setTransferError(err instanceof Error ? err.message : 'Ko‘chirishda xatolik yuz berdi')
    } finally {
      setTransferSaving(false)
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
      setSubPage('none')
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
      setSubPage('none')
    } catch (err) {
      setTeacherError(err instanceof Error ? err.message : 'Sinf rahbari qo‘shishda xatolik')
    } finally {
      setTeacherSaving(false)
    }
  }

  // ===== STANDALONE FULLSCREEN: SCHOOL CAMERAS =====
  if (subPage === 'cameras') {
    return (
      <SchoolCamerasPanel
        school={school}
        onBack={() => setSubPage('none')}
        canEdit
      />
    )
  }

  // ===== STANDALONE FULLSCREEN: ADD NEW CLASS =====
  if (subPage === 'add_class') {
    return (
      <div
        className="fixed inset-0 z-40 overflow-y-auto flex items-center justify-center p-6 view-animate"
        style={{ background: 'var(--bg-app)' }}
      >
        <div className="w-full max-w-lg space-y-5">
          <button onClick={() => setSubPage('none')} className="btn-secondary !w-fit">
            <ArrowLeft className="w-4 h-4" />
            Sinflarga qaytish
          </button>

          <form onSubmit={handleAddClass} className="surface-card p-7 space-y-5 shadow-2xl">
          <div>
            <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
              Yangi sinf yaratish
            </h2>
            <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
              Sinf yaratilgandan so‘ng uning ichidagi <b>Sinf Sozlamalari</b> bo‘limidan aniq
              kirish va chiqish vaqtini belgilashingiz mumkin.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              Sinf nomi
            </label>
            <input
              className="input-field"
              placeholder="Masalan: 1-A, 2-B, 7-A..."
              required
              autoFocus
              value={addClassName}
              onChange={(e) => setAddClassName(e.target.value)}
            />
          </div>

          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Sinf yaratilgach, tasodifiy Login va Parol avtomatik tayyorlanib pastki o‘ng
            burchakda bildirishnoma sifatida ko‘rsatiladi.
          </p>

          {addError && <div className="text-xs text-rose-500">{addError}</div>}

          <div className="flex items-center gap-2.5 pt-1">
            <button type="submit" disabled={addSaving} className="btn-primary">
              <Plus className="w-4 h-4" />
              {addSaving ? 'Yaratilmoqda...' : 'Sinf yaratish'}
            </button>
            <button
              type="button"
              onClick={() => setSubPage('none')}
              className="btn-secondary"
            >
              Bekor qilish
            </button>
          </div>
        </form>
        </div>
      </div>
    )
  }

  // ===== STANDALONE FULLSCREEN: CLASS SETTINGS =====
  if (subPage === 'class_settings' && selectedClass) {
    return (
      <div
        className="fixed inset-0 z-40 overflow-y-auto flex items-center justify-center p-6 view-animate"
        style={{ background: 'var(--bg-app)' }}
      >
        <div className="w-full max-w-lg space-y-5">
          <button onClick={() => setSubPage('none')} className="btn-secondary !w-fit">
            <ArrowLeft className="w-4 h-4" />
            {selectedClass} sinfiga qaytish
          </button>

          <form onSubmit={saveClassSettings} className="surface-card p-7 space-y-5 shadow-2xl">
          <div>
            <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
              Sinf Sozlamalari — {selectedClass}
            </h2>
            <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
              Ushbu sinf uchun kirish, chiqish va kechikish chegarasini belgilang.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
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
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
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

          <div className="max-w-xs">
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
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

          <div className="flex items-center gap-2.5 pt-1">
            <button type="submit" disabled={schedSaving} className="btn-primary">
              <Save className="w-4 h-4" />
              {schedSaving ? 'Saqlanmoqda...' : 'Saqlash'}
            </button>
            <button type="button" onClick={() => setSubPage('none')} className="btn-secondary">
              Orqaga
            </button>
          </div>
        </form>

        {/* Safe Delete / Archive Zone */}
        <div className="surface-card p-6 space-y-3 border border-rose-500/20">
          <h3 className="text-sm font-semibold text-rose-500">Sinfni o‘chirish va arxivlash</h3>
          {classStudents.length === 0 ? (
            <>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Bu sinf bo‘sh (0 o‘quvchi). Uni xavfsiz o‘chirishingiz mumkin.
              </p>
              <button
                type="button"
                disabled={schedSaving}
                onClick={handleDeleteEmptyClass}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-500/12 text-rose-500 border border-rose-500/30 hover:bg-rose-500/20 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Bo‘sh sinfni o‘chirish
              </button>
            </>
          ) : (
            <>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Bu sinfda <b>{classStudents.length} ta faol o‘quvchi</b> bor. Tarixiy davomat
                yo‘qolmasligi uchun sinfni butunlay o‘chirish bloklangan. Bitirishda Face ID
                ma’lumotlarini xavfsiz o‘chirib, tarixni arxivda saqlashingiz mumkin.
              </p>
              <button
                type="button"
                disabled={schedSaving}
                onClick={handleArchiveClassFaces}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-500/12 text-amber-500 border border-amber-500/30 hover:bg-amber-500/20 cursor-pointer"
              >
                Face ID ni o‘chirib arxivlash
              </button>
            </>
          )}
        </div>
        </div>
      </div>
    )
  }

  // ===== STANDALONE FULLSCREEN: CSV IMPORT =====
  if (subPage === 'import_csv') {
    return (
      <div
        className="fixed inset-0 z-40 overflow-y-auto flex items-center justify-center p-6 view-animate"
        style={{ background: 'var(--bg-app)' }}
      >
        <div className="w-full max-w-lg space-y-5">
          <button onClick={() => setSubPage('none')} className="btn-secondary !w-fit">
            <ArrowLeft className="w-4 h-4" />
            Sinflarga qaytish
          </button>

          <form onSubmit={handleImportCsv} className="surface-card p-7 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                  O‘quvchilarni CSV orqali yuklash
                </h2>
                <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                  Ustunlar: <code className="font-mono">first_name, last_name, class_name, student_code, gender, pinfl</code>
                </p>
              </div>
              <button
                type="button"
                onClick={downloadSampleCsv}
                className="btn-secondary !px-2.5 !py-1.5 text-xs shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Namuna
              </button>
            </div>

            <input
              type="file"
              accept=".csv,text/csv"
              required
              onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
              className="input-field !py-3 cursor-pointer"
            />

            {csvResult && (
              <div className="space-y-1.5">
                <div className={`text-xs font-medium ${csvResult.ok ? 'text-emerald-500' : 'text-rose-500'}`}>
                  {csvResult.text}
                </div>
                {csvResult.errors && csvResult.errors.length > 0 && (
                  <div className="surface-elevated p-2.5 text-[11px] text-amber-400 space-y-0.5 max-h-32 overflow-y-auto">
                    {csvResult.errors.map((err, i) => (
                      <div key={i}>{err}</div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center gap-2.5 pt-1">
              <button type="submit" disabled={csvUploading || !csvFile} className="btn-primary">
                <Upload className="w-4 h-4" />
                {csvUploading ? 'Yuklanmoqda...' : 'Import qilish'}
              </button>
              <button type="button" onClick={() => setSubPage('none')} className="btn-secondary">
                Yopish
              </button>
            </div>
          </form>
        </div>
      </div>
    )
  }

  // ===== STANDALONE FULLSCREEN: BROWSER WEBCAM FACE ID CAPTURE =====
  if (subPage === 'capture_face' && faceStudent && selectedClass) {
    return (
      <div
        className="fixed inset-0 z-40 overflow-y-auto flex items-center justify-center p-6 view-animate"
        style={{ background: 'var(--bg-app)' }}
      >
        <div className="w-full max-w-lg space-y-5">
          <button
            onClick={() => {
              setFaceStudent(null)
              setSubPage('none')
            }}
            className="btn-secondary !w-fit"
          >
            <ArrowLeft className="w-4 h-4" />
            {selectedClass} sinfiga qaytish
          </button>

          <div className="surface-card p-6 space-y-4 shadow-2xl">
            <div>
              <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                Face ID rasmga olish
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                <b>{faceStudent.full_name || `${faceStudent.first_name} ${faceStudent.last_name}`}</b>{' '}
                ({selectedClass}) — kameraga to‘g‘ri qarang
              </p>
            </div>

            <div
              className="aspect-video rounded-xl overflow-hidden flex items-center justify-center border"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              {camError ? (
                <div className="text-xs text-rose-500 px-6 text-center">{camError}</div>
              ) : (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
              )}
            </div>

            {camMsg && (
              <div className={`text-xs ${camMsg.ok ? 'text-emerald-500' : 'text-rose-500'}`}>
                {camMsg.text}
              </div>
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={camSaving || Boolean(camError)}
                onClick={handleCaptureAndSaveFace}
                className="btn-primary"
              >
                <Camera className="w-4 h-4" />
                {camSaving ? 'Saqlanmoqda...' : 'Suratga olish va saqlash'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setFaceStudent(null)
                  setSubPage('none')
                }}
                className="btn-secondary"
              >
                Yopish
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ===== STANDALONE FULLSCREEN: TRANSFER STUDENT TO ANOTHER CLASS =====
  if (subPage === 'transfer_student' && transferStudent && selectedClass) {
    const otherClasses = classCards.filter(
      (c) => c.class_name.trim().toLowerCase() !== selectedClass.trim().toLowerCase(),
    )
    return (
      <div
        className="fixed inset-0 z-40 overflow-y-auto flex items-center justify-center p-6 view-animate"
        style={{ background: 'var(--bg-app)' }}
      >
        <div className="w-full max-w-lg space-y-5">
          <button
            onClick={() => {
              setTransferStudent(null)
              setSubPage('none')
            }}
            className="btn-secondary !w-fit"
          >
            <ArrowLeft className="w-4 h-4" />
            {selectedClass} sinfiga qaytish
          </button>

          <form onSubmit={handleTransferStudent} className="surface-card p-7 space-y-5 shadow-2xl">
            <div>
              <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                O‘quvchini boshqa sinfga ko‘chirish
              </h2>
              <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                <b>{transferStudent.full_name || `${transferStudent.first_name} ${transferStudent.last_name}`}</b>{' '}
                (hozir: <b>{selectedClass}</b>). Eski davomat tarixi to‘liq saqlanib qoladi.
              </p>
            </div>

            {otherClasses.length > 0 && (
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  Mavjud sinfdan tanlang
                </label>
                <select
                  className="input-field"
                  value={otherClasses.some((c) => c.class_name === targetClassName) ? targetClassName : ''}
                  onChange={(e) => {
                    if (e.target.value) setTargetClassName(e.target.value)
                  }}
                >
                  <option value="">Sinfni tanlang...</option>
                  {otherClasses.map((c) => (
                    <option key={c.class_name} value={c.class_name}>
                      {c.class_name} ({c.students_count} o‘quvchi)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Yoki sinf nomini yozing
              </label>
              <input
                className="input-field"
                required
                placeholder="Masalan: 8-A"
                value={targetClassName}
                onChange={(e) => setTargetClassName(e.target.value)}
              />
            </div>

            {transferError && <div className="text-xs text-rose-500">{transferError}</div>}

            <div className="flex items-center gap-2.5 pt-1">
              <button type="submit" disabled={transferSaving} className="btn-primary">
                <ArrowRightLeft className="w-4 h-4" />
                {transferSaving ? 'Ko‘chirilmoqda...' : 'Ko‘chirish'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTransferStudent(null)
                  setSubPage('none')
                }}
                className="btn-secondary"
              >
                Bekor qilish
              </button>
            </div>
          </form>
        </div>
      </div>
    )
  }

  // ===== STANDALONE FULLSCREEN: ADD STUDENT TO CLASS =====
  if (subPage === 'add_student' && selectedClass) {
    return (
      <div
        className="fixed inset-0 z-50 overflow-y-auto p-6 view-animate"
        style={{ background: 'var(--bg-app)' }}
      >
        <div className="max-w-4xl mx-auto space-y-5">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                stopAddCamera()
                setSubPage('none')
              }}
              className="btn-secondary !w-fit"
            >
              <ArrowLeft className="w-4 h-4" />
              {selectedClass} sinfiga qaytish
            </button>
            <div className="text-right">
              <h2 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                Yangi o‘quvchi qo‘shish — {selectedClass}
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Ma’lumotlarni to‘ldiring va rasmni fayldan yoki kameradan oling
              </p>
            </div>
          </div>

          <form onSubmit={handleAddStudentInClass} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Student Info */}
            <div className="surface-card p-6 space-y-4 lg:col-span-6">
              <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Shaxsiy ma’lumotlar
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    Ism *
                  </label>
                  <input
                    className="input-field"
                    required
                    autoFocus
                    value={studentForm.first_name}
                    onChange={(e) => setStudentForm({ ...studentForm, first_name: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    Familiya *
                  </label>
                  <input
                    className="input-field"
                    required
                    value={studentForm.last_name}
                    onChange={(e) => setStudentForm({ ...studentForm, last_name: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    Jinsi
                  </label>
                  <select
                    className="input-field"
                    value={studentForm.gender}
                    onChange={(e) => setStudentForm({ ...studentForm, gender: e.target.value })}
                  >
                    <option value="M">O‘g‘il bola</option>
                    <option value="F">Qiz bola</option>
                  </select>
                </div>
              </div>

              {studentError && <div className="text-xs text-rose-500">{studentError}</div>}

              <div className="flex items-center gap-2.5 pt-2">
                <button type="submit" disabled={studentSaving} className="btn-primary !w-fit">
                  <UserPlus className="w-4 h-4" />
                  {studentSaving ? 'Qo‘shilmoqda...' : 'O‘quvchini saqlash'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopAddCamera()
                    setSubPage('none')
                  }}
                  className="btn-secondary !w-fit"
                >
                  Bekor qilish
                </button>
              </div>
            </div>

            {/* Right: Photo from File OR Live Camera */}
            <div className="surface-card p-6 space-y-4 lg:col-span-6">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  O‘quvchi rasmi (Face ID)
                </h3>
                <div className="flex items-center gap-1.5">
                  <label className="btn-secondary !w-fit !py-1.5 !px-3 text-xs cursor-pointer inline-flex">
                    <Upload className="w-3.5 h-3.5" />
                    Fayldan
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (!file) return
                        if (file.size > 5 * 1024 * 1024) {
                          setStudentError('Rasm hajmi 5 MB dan oshmasligi kerak.')
                          return
                        }
                        stopAddCamera()
                        setStudentError('')
                        const reader = new FileReader()
                        reader.onload = () => {
                          if (typeof reader.result === 'string') {
                            setStudentPhotoBase64(reader.result)
                          }
                        }
                        reader.readAsDataURL(file)
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (addCamOpen) stopAddCamera()
                      else void startAddCamera()
                    }}
                    className={addCamOpen ? 'btn-primary !w-fit !py-1.5 !px-3 text-xs' : 'btn-secondary !w-fit !py-1.5 !px-3 text-xs'}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    {addCamOpen ? 'Kamerani yopish' : 'Kameradan'}
                  </button>
                </div>
              </div>

              <div
                className="rounded-2xl border border-dashed overflow-hidden flex items-center justify-center min-h-[260px] relative"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                {addCamOpen ? (
                  <video
                    ref={addVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-[260px] object-cover"
                  />
                ) : studentPhotoBase64 ? (
                  <img
                    src={studentPhotoBase64}
                    alt="O‘quvchi rasmi"
                    className="w-full h-[260px] object-contain"
                  />
                ) : (
                  <div className="text-center space-y-2 p-6" style={{ color: 'var(--text-muted)' }}>
                    <Camera className="w-10 h-10 mx-auto opacity-40" />
                    <p className="text-xs font-medium">Rasm tanlanmagan</p>
                    <p className="text-[11px] opacity-75">
                      “Fayldan” yoki “Kameradan” tugmasini bosing (max 5 MB)
                    </p>
                  </div>
                )}
              </div>

              {addCamError && <div className="text-xs text-rose-400">{addCamError}</div>}

              <div className="flex items-center justify-between gap-2">
                {addCamOpen ? (
                  <button
                    type="button"
                    onClick={captureFromAddCamera}
                    className="btn-primary !w-fit"
                  >
                    <Camera className="w-4 h-4" />
                    Suratga olish
                  </button>
                ) : studentPhotoBase64 ? (
                  <button
                    type="button"
                    onClick={() => setStudentPhotoBase64('')}
                    className="btn-secondary !w-fit text-xs text-rose-400"
                  >
                    <X className="w-3.5 h-3.5" />
                    Rasmni olib tashlash
                  </button>
                ) : (
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Ixtiyoriy — rasm keyinroq ham qo‘shilishi mumkin
                  </span>
                )}
              </div>
            </div>
          </form>
        </div>
      </div>
    )
  }

  // ===== STANDALONE FULLSCREEN: ASSIGN HOMEROOM TEACHER =====
  if (subPage === 'assign_teacher' && selectedClass) {
    return (
      <div
        className="fixed inset-0 z-40 overflow-y-auto flex items-center justify-center p-6 view-animate"
        style={{ background: 'var(--bg-app)' }}
      >
        <div className="w-full max-w-lg space-y-5">
          <button onClick={() => setSubPage('none')} className="btn-secondary !w-fit">
            <ArrowLeft className="w-4 h-4" />
            {selectedClass} sinfiga qaytish
          </button>

          <div className="surface-card p-7 space-y-5 shadow-2xl">
          <div>
            <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
              Sinf rahbari — {selectedClass}
            </h2>
            <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
              Mavjud o‘qituvchini tanlang yoki yangisini qo‘shing.
            </p>
          </div>

          <div className="inline-flex p-1 rounded-xl surface-elevated w-full">
            <button
              type="button"
              onClick={() => setTeacherMode('select')}
              className="flex-1 py-2 rounded-lg text-xs font-semibold cursor-pointer transition"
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
              className="flex-1 py-2 rounded-lg text-xs font-semibold cursor-pointer transition"
              style={{
                background: teacherMode === 'create' ? 'var(--accent)' : 'transparent',
                color: teacherMode === 'create' ? '#fff' : 'var(--text-secondary)',
              }}
            >
              Yangi o‘qituvchi
            </button>
          </div>

          {teacherMode === 'select' ? (
            <form onSubmit={handleAssignExistingTeacher} className="space-y-4">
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
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Hali o‘qituvchilar yo‘q. <b>Yangi o‘qituvchi</b> bo‘limidan qo‘shing.
                </p>
              )}
              {teacherError && <div className="text-xs text-rose-500">{teacherError}</div>}
              <div className="flex items-center gap-2.5">
                <button
                  type="submit"
                  disabled={teacherSaving || teachers.length === 0}
                  className="btn-primary"
                >
                  <Save className="w-4 h-4" />
                  {teacherSaving ? 'Saqlanmoqda...' : 'Tayinlash'}
                </button>
                <button type="button" onClick={() => setSubPage('none')} className="btn-secondary">
                  Bekor qilish
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleAddTeacherInClass} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  className="input-field"
                  placeholder="Ism"
                  required
                  value={teacherForm.first_name}
                  onChange={(e) => setTeacherForm({ ...teacherForm, first_name: e.target.value })}
                />
                <input
                  className="input-field"
                  placeholder="Familiya"
                  required
                  value={teacherForm.last_name}
                  onChange={(e) => setTeacherForm({ ...teacherForm, last_name: e.target.value })}
                />
                <input
                  className="input-field"
                  placeholder="Fan (Matematika)"
                  value={teacherForm.subject}
                  onChange={(e) => setTeacherForm({ ...teacherForm, subject: e.target.value })}
                />
                <input
                  className="input-field"
                  placeholder="Telefon (+998...)"
                  value={teacherForm.phone_number}
                  onChange={(e) => setTeacherForm({ ...teacherForm, phone_number: e.target.value })}
                />
              </div>
              {teacherError && <div className="text-xs text-rose-500">{teacherError}</div>}
              <div className="flex items-center gap-2.5">
                <button type="submit" disabled={teacherSaving} className="btn-primary">
                  <Save className="w-4 h-4" />
                  {teacherSaving ? 'Saqlanmoqda...' : 'Qo‘shish va biriktirish'}
                </button>
                <button type="button" onClick={() => setSubPage('none')} className="btn-secondary">
                  Bekor qilish
                </button>
              </div>
            </form>
          )}
        </div>
        </div>
      </div>
    )
  }

  // ===== CLASS DETAIL VIEW =====
  if (selectedClass) {
    const sched = scheduleByClass.get(selectedClass.trim().toLowerCase())
    return (
      <div className="space-y-4 view-animate">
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
                  setSubPage('add_student')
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
                  setSubPage('assign_teacher')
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
            Kirish:{' '}
            <b className="font-mono text-emerald-500">
              {sched?.school_start_time || '08:00'}
            </b>
          </span>
          <span style={{ color: 'var(--text-muted)' }}>
            Chiqish:{' '}
            <b className="font-mono text-sky-500">{sched?.school_end_time || '13:00'}</b>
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
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => {
                                setFaceStudent(st)
                                setSubPage('capture_face')
                              }}
                              className="p-1.5 rounded-lg hover:bg-emerald-500/10 hover:text-emerald-500 cursor-pointer"
                              style={{
                                color:
                                  st.has_face_encoding || st.face_encoding
                                    ? '#10b981'
                                    : 'var(--text-muted)',
                              }}
                              title="Face ID rasmga olish (veb-kamera)"
                            >
                              <Camera className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => {
                                setTransferStudent(st)
                                setTargetClassName('')
                                setTransferError('')
                                setSubPage('transfer_student')
                              }}
                              className="p-1.5 rounded-lg hover:bg-indigo-500/10 hover:text-indigo-400 cursor-pointer"
                              style={{ color: 'var(--text-muted)' }}
                              title="Boshqa sinfga ko‘chirish"
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteStudentInClass(st)}
                              className="p-1.5 rounded-lg hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                              style={{ color: 'var(--text-muted)' }}
                              title="O‘chirish"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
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

        {/* Floating Credentials Notification */}
        {createdToast && (
          <div className="fixed bottom-5 right-5 z-50 w-[340px] max-w-[calc(100vw-2.5rem)] surface-card p-4 shadow-2xl border border-emerald-500/30 space-y-3 view-animate">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-emerald-500">
                  Sinf yaratildi — {createdToast.className}
                </div>
                <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  /teacher kirish ma’lumotlarini saqlab oling
                </div>
              </div>
              <button
                onClick={() => setCreatedToast(null)}
                className="p-1 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="surface-elevated p-3 space-y-1.5 text-xs font-mono">
              <div className="flex items-center justify-between gap-2">
                <span style={{ color: 'var(--text-muted)' }}>Login:</span>
                <span style={{ color: 'var(--text-primary)' }}>{createdToast.username}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span style={{ color: 'var(--text-muted)' }}>Parol:</span>
                <span style={{ color: 'var(--text-primary)' }}>{createdToast.password}</span>
              </div>
            </div>
            <button
              onClick={() => {
                navigator.clipboard.writeText(
                  `Sinf: ${createdToast.className}\nLogin: ${createdToast.username}\nParol: ${createdToast.password}`,
                )
                setCopiedToast(true)
              }}
              className="btn-secondary w-full !py-1.5 text-xs"
            >
              {copiedToast ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  Nusxa olindi
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Nusxa olish
                </>
              )}
            </button>
          </div>
        )}
      </div>
    )
  }

  // ===== CLASSES LIST (Search + Grid/List Toggle + Add Class) =====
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
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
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

          <button
            onClick={() => setSubPage('cameras')}
            className="btn-secondary !w-fit shrink-0"
          >
            <Camera className="w-4 h-4" />
            Kameralar
          </button>

          {canEditClassSettings && (
            <>
              <button
                onClick={() => {
                  setCsvFile(null)
                  setCsvResult(null)
                  setSubPage('import_csv')
                }}
                className="btn-secondary !w-fit shrink-0"
              >
                <Upload className="w-4 h-4" />
                CSV import
              </button>
              <button
                onClick={() => {
                  setAddError('')
                  setAddClassName('')
                  setSubPage('add_class')
                }}
                className="btn-primary !w-fit shrink-0"
              >
                <Plus className="w-4 h-4" />
                Sinf qo‘shish
              </button>
            </>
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
                  <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {sched ? `${sched.school_start_time}–${sched.school_end_time}` : '08:00'}
                  </span>
                </div>
                <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {cls.students_count} o‘quvchi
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
                      className="text-xs truncate"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {homeroom
                        ? homeroom.full_name || `${homeroom.first_name} ${homeroom.last_name}`
                        : 'Sinf rahbari yo‘q'}
                    </span>
                  </div>
                  <div className="flex items-center gap-5 shrink-0">
                    <span className="text-xs hidden sm:inline" style={{ color: 'var(--text-secondary)' }}>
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

      {/* Floating Credentials Toast (Bottom-Right on Classes List) */}
      {createdToast && (
        <div className="fixed bottom-6 right-6 z-50 w-[340px] max-w-[calc(100vw-2.5rem)] surface-card p-4 shadow-2xl border border-emerald-500/30 space-y-3 view-animate">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-emerald-500">
                Sinf yaratildi — {createdToast.className}
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Sinf rahbari kirish ma’lumotlari (/teacher)
              </div>
            </div>
            <button
              onClick={() => setCreatedToast(null)}
              className="p-1 cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="surface-elevated p-3 space-y-1.5 text-xs font-mono">
            <div className="flex items-center justify-between gap-2">
              <span style={{ color: 'var(--text-muted)' }}>Login:</span>
              <span style={{ color: 'var(--text-primary)' }}>{createdToast.username}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span style={{ color: 'var(--text-muted)' }}>Parol:</span>
              <span style={{ color: 'var(--text-primary)' }}>{createdToast.password}</span>
            </div>
          </div>
          <button
            onClick={() => {
              navigator.clipboard.writeText(
                `Sinf: ${createdToast.className}\nLogin: ${createdToast.username}\nParol: ${createdToast.password}`,
              )
              setCopiedToast(true)
            }}
            className="btn-secondary w-full !py-1.5 text-xs"
          >
            {copiedToast ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                Nusxa olindi
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Nusxa olish
              </>
            )}
          </button>
        </div>
      )}
    </div>
  )
}
