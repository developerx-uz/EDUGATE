import { useEffect, useState } from 'react'
import { Download, Search } from 'lucide-react'
import { api } from '../lib/api'
import type { AttendanceLog, DailyAttendanceSummary, School } from '../types'
import { StatusBadge } from '../components/StatusBadge'

interface AttendanceViewProps {
  schools: School[]
  isSchoolAdmin: boolean
}

export function AttendanceView({ schools, isSchoolAdmin }: AttendanceViewProps) {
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

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl surface-elevated w-fit">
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

      {/* Summary Chips */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: 'Jami', val: summary.total_students, color: 'var(--text-primary)' },
            { label: 'Keldi', val: summary.present_count, color: '#10b981' },
            { label: 'Kechikdi', val: summary.late_count, color: '#f59e0b' },
            { label: 'Chiqdi', val: summary.exited_count, color: '#0ea5e9' },
            { label: 'Kelmadi', val: summary.absent_count, color: '#f43f5e' },
          ].map((c) => (
            <div key={c.label} className="surface-card px-4 py-3">
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {c.label}
              </div>
              <div className="text-lg font-bold font-mono mt-0.5" style={{ color: c.color }}>
                {c.val}
              </div>
            </div>
          ))}
        </div>
      )}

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
