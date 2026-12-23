import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  GraduationCap,
  School as SchoolIcon,
  UserCheck,
  UserX,
} from 'lucide-react'
import type {
  DailyAttendanceSummary,
  DashboardStats,
  School,
  WeeklyStatPoint,
} from '../types'
import { StatusBadge } from '../components/StatusBadge'

interface DashboardViewProps {
  stats: DashboardStats | null
  weekly: WeeklyStatPoint[]
  schools: School[]
  summary: DailyAttendanceSummary | null
  onNavigate: (tab: 'attendance' | 'schools' | 'students' | 'devices') => void
}

export function DashboardView({
  stats,
  weekly,
  schools,
  summary,
  onNavigate,
}: DashboardViewProps) {
  const kpis = [
    {
      label: 'Jami maktablar',
      value: stats?.schools_count ?? schools.length,
      hint: 'Ulangan muassasalar',
      icon: SchoolIcon,
      color: '#6366f1',
      tab: 'schools' as const,
    },
    {
      label: 'Jami o‘quvchilar',
      value: stats?.students_count ?? summary?.total_students ?? 0,
      hint: `${stats?.boys_count ?? 0} o‘g‘il · ${stats?.girls_count ?? 0} qiz`,
      icon: GraduationCap,
      color: '#0ea5e9',
      tab: 'students' as const,
    },
    {
      label: 'Bugun keldi',
      value: summary?.present_count ?? stats?.today_entries ?? 0,
      hint: `${summary?.late_count ?? stats?.today_lates ?? 0} ta kechikdi`,
      icon: UserCheck,
      color: '#10b981',
      tab: 'attendance' as const,
    },
    {
      label: 'Kameralar onlayn',
      value: `${stats?.online_devices_count ?? 0}/${stats?.devices_count ?? 0}`,
      hint: 'Real vaqt aloqasi',
      icon: Camera,
      color: '#8b5cf6',
      tab: 'devices' as const,
    },
  ]

  const chartData = weekly.map((w, idx) => ({
    name: w.label || w.day || (w.date ? w.date.slice(5) : `Kun ${idx + 1}`),
    keldi: w.on_time ?? w.present ?? w.entries ?? 0,
    kechikdi: w.late ?? 0,
  }))

  const topSchools = [...schools]
    .sort((a, b) => (b.attendance_rate ?? 0) - (a.attendance_rate ?? 0))
    .slice(0, 5)

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.label}
              onClick={() => onNavigate(item.tab)}
              className="surface-card surface-card-hover p-5 text-left cursor-pointer w-full"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    {item.label}
                  </div>
                  <div
                    className="text-2xl font-bold tracking-tight mt-2 font-mono"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {item.value}
                  </div>
                  <div className="text-[11px] mt-1.5" style={{ color: 'var(--text-secondary)' }}>
                    {item.hint}
                  </div>
                </div>
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{ background: `${item.color}1a`, color: item.color }}
                >
                  <Icon className="w-5 h-5" />
                </div>
              </div>
            </button>
          )
        })}
      </div>

      {/* Today Gate Status Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          {
            label: 'O‘z vaqtida',
            value: summary?.on_time_count ?? 0,
            icon: CheckCircle2,
            cls: 'text-emerald-500',
          },
          {
            label: 'Kechikdi',
            value: summary?.late_count ?? 0,
            icon: AlertTriangle,
            cls: 'text-amber-500',
          },
          {
            label: 'Kelmadi',
            value: summary?.absent_count ?? 0,
            icon: UserX,
            cls: 'text-rose-500',
          },
          {
            label: 'Davomat foizi',
            value: `${summary?.attendance_rate ?? 0}%`,
            icon: UserCheck,
            cls: 'text-indigo-500',
          },
        ].map((s) => {
          const Icon = s.icon
          return (
            <div key={s.label} className="surface-card px-4 py-3 flex items-center gap-3">
              <Icon className={`w-4 h-4 shrink-0 ${s.cls}`} />
              <div>
                <div className="text-sm font-bold font-mono" style={{ color: 'var(--text-primary)' }}>
                  {s.value}
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {s.label}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Charts + Top Schools */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="surface-card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Haftalik davomat dinamikasi
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                O‘z vaqtida kelganlar va kechikishlar soni
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} barGap={4}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(113,113,122,0.18)" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: '#71717a', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#71717a', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      background: '#18181c',
                      border: '1px solid rgba(255,255,255,0.1)',
                      borderRadius: '10px',
                      color: '#f4f4f5',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="keldi" name="O‘z vaqtida" fill="#6366f1" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="kechikdi" name="Kechikdi" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div
                className="h-full flex items-center justify-center text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                Haftalik ma’lumotlar hozircha mavjud emas
              </div>
            )}
          </div>
        </div>

        <div className="surface-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Maktablar reytingi
            </h2>
            <button
              onClick={() => onNavigate('schools')}
              className="text-xs font-medium cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              Hammasi
            </button>
          </div>
          <div className="space-y-2.5">
            {topSchools.length > 0 ? (
              topSchools.map((sc, idx) => (
                <div
                  key={sc.id}
                  className="surface-elevated px-3 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-6 h-6 rounded-md text-[11px] font-bold font-mono flex items-center justify-center shrink-0"
                      style={{
                        background: idx === 0 ? 'rgba(99,102,241,0.18)' : 'var(--bg-hover)',
                        color: idx === 0 ? '#6366f1' : 'var(--text-secondary)',
                      }}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                        {sc.name}
                      </div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {sc.students_count ?? 0} o‘quvchi
                      </div>
                    </div>
                  </div>
                  <div className="text-xs font-bold font-mono" style={{ color: 'var(--text-primary)' }}>
                    {sc.attendance_rate ?? 0}%
                  </div>
                </div>
              ))
            ) : (
              <div className="text-xs py-8 text-center" style={{ color: 'var(--text-muted)' }}>
                Maktablar qo‘shilmagan
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Gate Activity */}
      <div className="surface-card overflow-hidden">
        <div
          className="px-5 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Bugungi darvoza holati (1 kirish / 1 chiqish)
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Oxirgi o‘quvchilar ro‘yxati
            </p>
          </div>
          <button
            onClick={() => onNavigate('attendance')}
            className="btn-secondary !text-xs"
          >
            To‘liq ko‘rish
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead style={{ color: 'var(--text-muted)', background: 'var(--bg-elevated)' }}>
              <tr>
                <th className="px-5 py-3 font-medium">O‘quvchi</th>
                <th className="px-5 py-3 font-medium">Sinf</th>
                <th className="px-5 py-3 font-medium">Kirish</th>
                <th className="px-5 py-3 font-medium">Chiqish</th>
                <th className="px-5 py-3 font-medium">Holat</th>
              </tr>
            </thead>
            <tbody>
              {(summary?.rows || []).slice(0, 6).map((row) => (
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
                  <td
                    colSpan={5}
                    className="px-5 py-8 text-center"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Bugun hali davomat yozuvlari yo‘q
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
