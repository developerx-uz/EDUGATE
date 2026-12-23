import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  LogOut,
  MapPin,
  Search,
  Users,
  UserX,
} from 'lucide-react'
import { api } from '../lib/api'
import type { AttendanceLog, DailyAttendanceSummary, School, Student } from '../types'
import { StatusBadge } from '../components/StatusBadge'

interface AttendanceViewProps {
  schools: School[]
  students: Student[]
  isSchoolAdmin: boolean
}

function inferGradeAndAge(className: string): { grade: number; group: 'small' | 'mid' | 'senior'; estAge: number } | null {
  const m = (className || '').trim().match(/^(\d{1,2})/)
  if (!m) return null
  const grade = Number.parseInt(m[1], 10)
  if (grade < 1 || grade > 11) return null
  const estAge = grade + 6
  if (grade <= 4) return { grade, group: 'small', estAge }
  if (grade <= 8) return { grade, group: 'mid', estAge }
  return { grade, group: 'senior', estAge }
}

function inferGender(st: Student): 'M' | 'F' {
  if (st.gender === 'F') return 'F'
  if (st.gender === 'M') return 'M'
  const ln = (st.last_name || '').trim().toLowerCase()
  if (ln.endsWith('va') || ln.endsWith('qizi') || ln.endsWith('yeva') || ln.endsWith('ova')) {
    return 'F'
  }
  return 'M'
}

export function AttendanceView({ schools, students, isSchoolAdmin }: AttendanceViewProps) {
  const [mode, setMode] = useState<'daily' | 'logs'>('daily')
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [schoolId, setSchoolId] = useState('')
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [summary, setSummary] = useState<DailyAttendanceSummary | null>(null)
  const [logs, setLogs] = useState<AttendanceLog[]>([])
  const [loading, setLoading] = useState(false)

  async function loadData() {
    setLoading(true)
    try {
      const [sumRes, logRes] = await Promise.all([
        api.getDailySummary({ date, school_id: schoolId, status }),
        api.getTodayLogs({ date, school_id: schoolId }),
      ])
      setSummary(sumRes)
      setLogs(logRes)
    } catch {
      // handled gracefully via empty state
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [date, schoolId, status])

  const scopedStudents = useMemo(
    () => (schoolId ? students.filter((s) => s.school_id === schoolId) : students),
    [students, schoolId],
  )

  const demographics = useMemo(() => {
    let boys = 0
    let girls = 0
    let small = 0
    let mid = 0
    let senior = 0
    let ageSum = 0
    let ageCount = 0

    for (const st of scopedStudents) {
      if (inferGender(st) === 'F') girls += 1
      else boys += 1

      const info = inferGradeAndAge(st.class_name)
      if (info) {
        ageSum += info.estAge
        ageCount += 1
        if (info.group === 'small') small += 1
        else if (info.group === 'mid') mid += 1
        else senior += 1
      }
    }

    const avgAge = ageCount > 0 ? (ageSum / ageCount).toFixed(1) : '—'
    return {
      boys,
      girls,
      avgAge,
      genderData: [
        { name: 'O‘g‘il bolalar', value: boys, color: '#3b82f6' },
        { name: 'Qiz bolalar', value: girls, color: '#ec4899' },
      ],
      ageData: [
        { name: 'Kichik (1–4)', soni: small, color: '#10b981' },
        { name: 'O‘rta (5–8)', soni: mid, color: '#6366f1' },
        { name: 'Katta (9–11)', soni: senior, color: '#f59e0b' },
      ],
    }
  }, [scopedStudents])

  const regionData = useMemo(() => {
    const map = new Map<string, number>()
    for (const sc of schools) {
      const region = (sc.address || sc.name || 'Boshqa').split(',')[0].trim() || 'Boshqa'
      map.set(region, (map.get(region) || 0) + (sc.students_count ?? 0))
    }
    return Array.from(map.entries())
      .map(([name, soni]) => ({ name, soni }))
      .sort((a, b) => b.soni - a.soni)
      .slice(0, 6)
  }, [schools])

  const q = search.trim().toLowerCase()
  const filteredRows = (summary?.rows || []).filter(
    (r) =>
      !q ||
      r.student_name.toLowerCase().includes(q) ||
      r.student_code.toLowerCase().includes(q) ||
      r.class_name.toLowerCase().includes(q),
  )
  const filteredLogs = logs.filter(
    (l) =>
      !q ||
      l.student_name.toLowerCase().includes(q) ||
      (l.class_name || '').toLowerCase().includes(q) ||
      (l.device_name || '').toLowerCase().includes(q),
  )

  const rate = summary?.attendance_rate ?? 0
  const hasGenderData = demographics.boys + demographics.girls > 0
  const hasAgeData = demographics.ageData.some((d) => d.soni > 0)

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="inline-flex p-1 rounded-xl border w-fit"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <button
            onClick={() => setMode('daily')}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition"
            style={{
              background: mode === 'daily' ? 'var(--accent)' : 'transparent',
              color: mode === 'daily' ? '#fff' : 'var(--text-secondary)',
            }}
          >
            Kunlik 1+1 xulosa
          </button>
          <button
            onClick={() => setMode('logs')}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition"
            style={{
              background: mode === 'logs' ? 'var(--accent)' : 'transparent',
              color: mode === 'logs' ? '#fff' : 'var(--text-secondary)',
            }}
          >
            Jonli signallar
          </button>
        </div>

        <button onClick={() => api.downloadCsv()} className="btn-secondary !w-fit">
          <Download className="w-4 h-4" />
          CSV eksport
        </button>
      </div>

      {/* Filters */}
      <div className="surface-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
            Sana
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="input-field"
          />
        </div>
        {!isSchoolAdmin && (
          <div>
            <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
              Maktab
            </label>
            <select
              value={schoolId}
              onChange={(e) => setSchoolId(e.target.value)}
              className="input-field"
            >
              <option value="">Barcha maktablar</option>
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
            Holat
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="input-field"
          >
            <option value="">Hammasi</option>
            <option value="ON_TIME">O‘z vaqtida</option>
            <option value="LATE">Kechikdi</option>
            <option value="ABSENT">Kelmadi</option>
            <option value="EXITED">Chiqib ketgan</option>
            <option value="EARLY_LEAVE">Erta chiqdi</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
            Qidirish
          </label>
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ism, kod yoki sinf..."
              className="input-field !pl-8"
            />
          </div>
        </div>
      </div>

      {/* Day-Off Banner */}
      {summary?.is_day_off && (
        <div className="surface-card px-5 py-3.5 border border-sky-500/30 bg-sky-500/8 text-xs text-sky-400 font-medium">
          Bugun dam olish kuni: <b>{summary.day_off_reason || 'Dam olish'}</b> — o‘quvchilar
          “Kelmadi” sifatida belgilanmaydi.
        </div>
      )}

      {/* Rich KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label: 'Jami o‘quvchi', val: summary?.total_students ?? scopedStudents.length, color: '#6366f1', Icon: Users },
          { label: 'Keldi', val: summary?.present_count ?? 0, color: '#10b981', Icon: CheckCircle2 },
          { label: 'Kechikdi', val: summary?.late_count ?? 0, color: '#f59e0b', Icon: AlertTriangle },
          { label: 'Chiqdi', val: summary?.exited_count ?? 0, color: '#0ea5e9', Icon: LogOut },
          { label: 'Kelmadi', val: summary?.absent_count ?? 0, color: '#f43f5e', Icon: UserX },
        ].map(({ label, val, color, Icon }) => (
          <div key={label} className="surface-card p-4 flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: `${color}1a`, color }}
            >
              <Icon className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {label}
              </div>
              <div className="text-xl font-bold font-mono leading-tight" style={{ color }}>
                {val}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Modern Analytics Diagrams Row: Gender + Age Groups + Regions/Rate */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* 1. Gender Donut */}
        <div className="surface-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Jinsi bo‘yicha taqsimot
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                O‘g‘il va qiz o‘quvchilar nisbati
              </p>
            </div>
          </div>

          <div className="h-44">
            {hasGenderData ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={demographics.genderData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={44}
                    outerRadius={68}
                    paddingAngle={4}
                  >
                    {demographics.genderData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      background: '#18181c',
                      border: '1px solid rgba(255,255,255,0.1)',
                      borderRadius: '10px',
                      color: '#f4f4f5',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs" style={{ color: 'var(--text-muted)' }}>
                O‘quvchilar qo‘shilganda diagramma chiqadi
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="surface-elevated px-3 py-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                <span className="w-2 h-2 rounded-full bg-blue-500" />
                O‘g‘il
              </span>
              <span className="font-bold font-mono" style={{ color: 'var(--text-primary)' }}>
                {demographics.boys}
              </span>
            </div>
            <div className="surface-elevated px-3 py-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                <span className="w-2 h-2 rounded-full bg-pink-500" />
                Qiz
              </span>
              <span className="font-bold font-mono" style={{ color: 'var(--text-primary)' }}>
                {demographics.girls}
              </span>
            </div>
          </div>
        </div>

        {/* 2. Age Groups Bar Chart */}
        <div className="surface-card p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Yosh guruhlari
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Sinf darajasi asosida (taxminiy yosh)
              </p>
            </div>
            <span
              className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full shrink-0"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              O‘rt: {demographics.avgAge} yosh
            </span>
          </div>

          <div className="h-44">
            {hasAgeData ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={demographics.ageData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(113,113,122,0.18)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#71717a', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#71717a', fontSize: 10 }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      background: '#18181c',
                      border: '1px solid rgba(255,255,255,0.1)',
                      borderRadius: '10px',
                      color: '#f4f4f5',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="soni" name="O‘quvchilar" radius={[6, 6, 0, 0]}>
                    {demographics.ageData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Sinflar bo‘yicha ma’lumot kutilmoqda
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 text-[11px]">
            {demographics.ageData.map((d) => (
              <div key={d.name} className="surface-elevated px-2.5 py-1.5 text-center">
                <div className="font-bold font-mono" style={{ color: d.color }}>
                  {d.soni}
                </div>
                <div className="truncate text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {d.name.split(' ')[0]}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 3. Regions Distribution (or Attendance Progress on /school) */}
        <div className="surface-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-sky-500 shrink-0" />
            <div>
              <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                {isSchoolAdmin ? 'Davomat ko‘rsatkichi' : 'Hududlar kesimida'}
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {isSchoolAdmin ? 'Tanlangan sana bo‘yicha bajarilish' : 'Viloyat / hudud bo‘yicha o‘quvchilar'}
              </p>
            </div>
          </div>

          {!isSchoolAdmin && regionData.length > 0 ? (
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={regionData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(113,113,122,0.15)" horizontal={false} />
                  <XAxis type="number" tick={{ fill: '#71717a', fontSize: 10 }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <YAxis type="category" dataKey="name" width={88} tick={{ fill: '#a1a1aa', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      background: '#18181c',
                      border: '1px solid rgba(255,255,255,0.1)',
                      borderRadius: '10px',
                      color: '#f4f4f5',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="soni" name="O‘quvchilar" fill="#0ea5e9" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-44 flex flex-col items-center justify-center gap-3">
              <div className="text-4xl font-bold font-mono" style={{ color: rate >= 90 ? '#10b981' : rate >= 75 ? '#f59e0b' : '#f43f5e' }}>
                {rate}%
              </div>
              <div className="w-full h-2.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-elevated)' }}>
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.min(100, Math.max(0, rate))}%`,
                    background: rate >= 90 ? '#10b981' : rate >= 75 ? '#f59e0b' : '#f43f5e',
                  }}
                />
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {rate >= 90 ? 'Yuqori (Yashil daraja)' : rate >= 75 ? 'O‘rtacha (Sariq daraja)' : 'E’tibor talab etiladi (Qizil daraja)'}
              </div>
            </div>
          )}

          <div className="surface-elevated px-3 py-2 flex items-center justify-between text-xs">
            <span style={{ color: 'var(--text-secondary)' }}>Umumiy davomat</span>
            <span className="font-bold font-mono" style={{ color: 'var(--text-primary)' }}>
              {rate}%
            </span>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          {mode === 'daily' ? (
            <table className="w-full text-left text-xs">
              <thead style={{ background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}>
                <tr>
                  <th className="px-5 py-3 font-medium">O‘quvchi</th>
                  <th className="px-5 py-3 font-medium">Sinf</th>
                  <th className="px-5 py-3 font-medium">Kirish</th>
                  <th className="px-5 py-3 font-medium">Chiqish</th>
                  <th className="px-5 py-3 font-medium">Holat</th>
                  <th className="px-5 py-3 font-medium text-right">Face ID</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row) => (
                  <tr
                    key={row.student_id}
                    className="border-t"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <td className="px-5 py-3">
                      <div className="font-medium" style={{ color: 'var(--text-primary)' }}>
                        {row.student_name}
                      </div>
                      <div className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                        {row.student_code}
                      </div>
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
                    <td className="px-5 py-3 text-right">
                      {row.has_face_encoding ? (
                        <span className="text-emerald-500 font-medium">Ulangan</span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>Yo‘q</span>
                      )}
                    </td>
                  </tr>
                ))}
                {!loading && filteredRows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                      Ma’lumot topilmadi
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs">
              <thead style={{ background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}>
                <tr>
                  <th className="px-5 py-3 font-medium">O‘quvchi</th>
                  <th className="px-5 py-3 font-medium">Sinf</th>
                  <th className="px-5 py-3 font-medium">Qurilma</th>
                  <th className="px-5 py-3 font-medium">Hodisa</th>
                  <th className="px-5 py-3 font-medium">Holat</th>
                  <th className="px-5 py-3 font-medium">Vaqt</th>
                  <th className="px-5 py-3 font-medium text-right">Aniqlik</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.map((log) => (
                  <tr
                    key={log.id}
                    className="border-t"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <td className="px-5 py-3 font-medium" style={{ color: 'var(--text-primary)' }}>
                      {log.student_name}
                    </td>
                    <td className="px-5 py-3" style={{ color: 'var(--text-secondary)' }}>
                      {log.class_name}
                    </td>
                    <td className="px-5 py-3" style={{ color: 'var(--text-secondary)' }}>
                      {log.device_name || 'Darvoza'}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={log.event_type} />
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={log.status} />
                    </td>
                    <td className="px-5 py-3 font-mono" style={{ color: 'var(--text-secondary)' }}>
                      {log.event_time.slice(11, 19)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono" style={{ color: 'var(--accent)' }}>
                      {Math.round((log.confidence || 0) * 100)}%
                    </td>
                  </tr>
                ))}
                {!loading && filteredLogs.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                      Signallar topilmadi
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}
