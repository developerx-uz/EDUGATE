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
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Camera,
  CheckCircle2,
  GraduationCap,
  School as SchoolIcon,
  Server,
  ShieldCheck,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react'
import type {
  AuditLogItem,
  DailyAttendanceSummary,
  DashboardStats,
  Device,
  PortalMode,
  School,
  SystemHealth,
  WeeklyStatPoint,
} from '../types'
import { StatusBadge } from '../components/StatusBadge'

interface DashboardViewProps {
  portal: PortalMode
  stats: DashboardStats | null
  weekly: WeeklyStatPoint[]
  schools: School[]
  devices: Device[]
  auditLogs: AuditLogItem[]
  health: SystemHealth | null
  summary: DailyAttendanceSummary | null
  onNavigate: (
    tab:
      | 'attendance'
      | 'schools'
      | 'classes'
      | 'devices'
      | 'admins'
      | 'stats'
      | 'live_camera'
      | 'notifications'
      | 'settings',
  ) => void
}

export function DashboardView({
  portal,
  stats,
  weekly,
  schools,
  devices,
  auditLogs,
  health,
  summary,
  onNavigate,
}: DashboardViewProps) {
  // 1. DEVELOPER / SUPERADMIN (/admin) — Executive Control Center
  if (portal === 'admin') {
    const onlineDevices = devices.filter((d) => d.is_online).length
    const offlineDevices = devices.length - onlineDevices
    const totalStudents = schools.reduce((acc, s) => acc + (s.students_count ?? 0), 0)
    const apiOk = health?.status === 'online'
    const dbOk = Boolean(health?.database?.connected)

    const ACTION_LABELS: Record<string, { label: string; color: string; bg: string }> = {
      LOGIN: { label: 'Kirish', color: '#38bdf8', bg: 'rgba(56,189,248,0.12)' },
      SCHOOL_CREATE: { label: 'Maktab yaratildi', color: '#10b981', bg: 'rgba(16,185,129,0.12)' },
      SCHOOL_UPDATE: { label: 'Maktab yangilandi', color: '#6366f1', bg: 'rgba(99,102,241,0.12)' },
      SCHOOL_DELETE: { label: 'Maktab o‘chirildi', color: '#f43f5e', bg: 'rgba(244,63,94,0.12)' },
      USER_CREATE: { label: 'Boshqaruvchi qo‘shildi', color: '#10b981', bg: 'rgba(16,185,129,0.12)' },
      USER_UPDATE: { label: 'Profil tahrirlandi', color: '#6366f1', bg: 'rgba(99,102,241,0.12)' },
      USER_PASSWORD_RESET: { label: 'Parol yangilandi', color: '#f59e0b', bg: 'rgba(245,158,11,0.12)' },
      DEVICE_CREATE: { label: 'Kamera qo‘shildi', color: '#0ea5e9', bg: 'rgba(14,165,233,0.12)' },
      DEVICE_DELETE: { label: 'Kamera o‘chirildi', color: '#f43f5e', bg: 'rgba(244,63,94,0.12)' },
    }

    return (
      <div className="space-y-5 view-animate">
        {/* Hero Status Banner + Quick Actions */}
        <div
          className="surface-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative overflow-hidden"
          style={{
            background:
              'linear-gradient(135deg, rgba(99,102,241,0.16) 0%, rgba(16,185,129,0.06) 55%, var(--bg-surface) 100%)',
          }}
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-medium">
              <span
                className={`w-2 h-2 rounded-full ${apiOk && dbOk ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`}
              />
              <span style={{ color: apiOk && dbOk ? '#10b981' : '#f59e0b' }}>
                {apiOk && dbOk ? 'Barcha tizimlar barqaror ishlamoqda' : 'Tizim holati tekshirilmoqda'}
              </span>
              <span className="font-mono opacity-60">· v{health?.version || '1.1.0'}</span>
            </div>
            <h2 className="text-lg font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              EDUGATE Markaziy Boshqaruv Markazi
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              API: {apiOk ? 'Onlayn' : 'Oflayn'} · Baza: {dbOk ? (health?.database?.engine || 'Ulangan') : 'Uzilgan'} · Maktablar: {schools.length} ta · Kameralar: {onlineDevices}/{devices.length} onlayn
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button onClick={() => onNavigate('schools')} className="btn-primary !w-fit !py-2 !px-3.5 text-xs">
              <SchoolIcon className="w-3.5 h-3.5" />
              Maktablar
            </button>
            <button onClick={() => onNavigate('admins')} className="btn-secondary !w-fit !py-2 !px-3.5 text-xs">
              <ShieldCheck className="w-3.5 h-3.5" />
              Boshqaruvchilar
            </button>
            <button onClick={() => onNavigate('stats')} className="btn-secondary !w-fit !py-2 !px-3.5 text-xs">
              <BarChart3 className="w-3.5 h-3.5" />
              Statistika
            </button>
          </div>
        </div>

        {/* 4 Clean KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[
            {
              label: 'Ulangan maktablar',
              val: String(schools.length),
              sub: 'Har maktab — alohida login',
              icon: SchoolIcon,
              color: '#6366f1',
            },
            {
              label: 'Jami o‘quvchilar',
              val: String(totalStudents),
              sub: 'Barcha maktablar bo‘yicha',
              icon: Users,
              color: '#10b981',
            },
            {
              label: 'Kamera & Qurilmalar',
              val: `${onlineDevices} / ${devices.length}`,
              sub: offlineDevices > 0 ? `${offlineDevices} ta oflayn` : devices.length === 0 ? 'Maktab ichidan qo‘shiladi' : 'Hammasi onlayn',
              icon: Camera,
              color: '#0ea5e9',
            },
            {
              label: 'Infratuzilma',
              val: apiOk && dbOk ? '100%' : '—',
              sub: `API ${apiOk ? '✓' : '×'} · DB ${dbOk ? '✓' : '×'}`,
              icon: Server,
              color: '#8b5cf6',
            },
          ].map((c) => {
            const Icon = c.icon
            return (
              <div
                key={c.label}
                className="surface-card p-5 relative overflow-hidden flex items-start justify-between gap-3"
              >
                <div
                  className="absolute inset-x-0 top-0 h-[2px]"
                  style={{ background: `linear-gradient(90deg, ${c.color}, transparent)` }}
                />
                <div>
                  <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                    {c.label}
                  </div>
                  <div
                    className="text-2xl font-bold font-mono mt-1.5"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {c.val}
                  </div>
                  <div className="text-[11px] mt-1" style={{ color: 'var(--text-secondary)' }}>
                    {c.sub}
                  </div>
                </div>
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{ background: `${c.color}1a`, color: c.color }}
                >
                  <Icon className="w-5 h-5" />
                </div>
              </div>
            )
          })}
        </div>

        {/* Main 2-column grid: Schools overview + Readable Audit Stream */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="surface-card overflow-hidden lg:col-span-5 flex flex-col">
            <div
              className="px-5 py-3.5 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center gap-2">
                <SchoolIcon className="w-4 h-4 text-indigo-400" />
                <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Maktablar ro‘yxati
                </h2>
              </div>
              <button
                onClick={() => onNavigate('schools')}
                className="text-xs font-medium cursor-pointer flex items-center gap-1"
                style={{ color: 'var(--accent)' }}
              >
                Barchasi <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <div className="divide-y flex-1" style={{ borderColor: 'var(--border-subtle)' }}>
              {schools.slice(0, 6).map((sc) => (
                <button
                  key={sc.id}
                  onClick={() => onNavigate('schools')}
                  className="w-full text-left px-5 py-3 flex items-center justify-between gap-3 hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {sc.name}
                    </div>
                    <div className="text-[11px] font-mono truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {sc.code} · {sc.address || 'Manzil kiritilmagan'}
                    </div>
                  </div>
                  <div className="text-right shrink-0 text-[11px] font-mono" style={{ color: 'var(--text-secondary)' }}>
                    <div>{sc.students_count ?? 0} o‘quvchi</div>
                    <div style={{ color: 'var(--text-muted)' }}>
                      {sc.online_devices_count ?? 0}/{sc.devices_count ?? 0} cam
                    </div>
                  </div>
                </button>
              ))}
              {schools.length === 0 && (
                <div className="px-5 py-10 text-center space-y-2">
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Hozircha maktab qo‘shilmagan
                  </p>
                  <button onClick={() => onNavigate('schools')} className="btn-primary !w-fit mx-auto text-xs">
                    Maktab qo‘shish
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="surface-card overflow-hidden lg:col-span-7 flex flex-col">
            <div
              className="px-5 py-3.5 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-400" />
                <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  So‘nggi tizim harakatlari
                </h2>
              </div>
              <button
                onClick={() => onNavigate('notifications')}
                className="text-xs font-medium cursor-pointer flex items-center gap-1"
                style={{ color: 'var(--accent)' }}
              >
                Audit jurnali <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <div className="divide-y flex-1" style={{ borderColor: 'var(--border-subtle)' }}>
              {auditLogs.slice(0, 6).map((a) => {
                const meta = ACTION_LABELS[a.action] || {
                  label: a.action,
                  color: '#94a3b8',
                  bg: 'rgba(148,163,184,0.12)',
                }
                return (
                  <div key={a.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0"
                          style={{ background: meta.bg, color: meta.color }}
                        >
                          {meta.label}
                        </span>
                        <span className="text-[11px] font-mono opacity-60 truncate">
                          @{a.username || 'system'}
                        </span>
                      </div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
                        {a.details || '—'}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono shrink-0" style={{ color: 'var(--text-muted)' }}>
                      {a.created_at.slice(11, 19)}
                    </span>
                  </div>
                )
              })}
              {auditLogs.length === 0 && (
                <div className="px-5 py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  Audit yozuvlari yo‘q
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }

  // 2. MINISTRY / XALQ TA'LIMI (/edu) — Republic-wide Analytics & Rankings
  if (portal === 'edu') {
    const chartData = weekly.map((w, idx) => ({
      name: w.label || w.day || (w.date ? w.date.slice(5) : `Kun ${idx + 1}`),
      keldi: w.on_time ?? w.present ?? w.entries ?? 0,
      kechikdi: w.late ?? 0,
    }))
    const ranked = [...schools].sort((a, b) => (b.attendance_rate ?? 0) - (a.attendance_rate ?? 0))
    const avgRate =
      schools.length > 0
        ? Math.round(
            schools.reduce((sum, s) => sum + (s.attendance_rate ?? 0), 0) / schools.length,
          )
        : summary?.attendance_rate ?? 0

    return (
      <div className="space-y-6">
        {/* Executive Banner */}
        <div className="surface-card p-6 grid grid-cols-1 md:grid-cols-4 gap-6 items-center">
          <div className="md:col-span-2 space-y-1">
            <div className="text-[11px] uppercase tracking-wider font-semibold text-sky-500">
              Respublika Monitoringi (Read-Only)
            </div>
            <div className="text-3xl font-bold font-mono" style={{ color: 'var(--text-primary)' }}>
              {avgRate}% <span className="text-sm font-sans font-medium" style={{ color: 'var(--text-muted)' }}>o‘rtacha davomat</span>
            </div>
            <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              {schools.length} ta maktab · {stats?.students_count ?? 0} ta o‘quvchi qamrab olingan
            </div>
          </div>
          <div className="surface-elevated p-4 text-center">
            <div className="text-xl font-bold font-mono text-emerald-500">
              {summary?.present_count ?? stats?.today_entries ?? 0}
            </div>
            <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Bugun maktabda
            </div>
          </div>
          <div className="surface-elevated p-4 text-center">
            <div className="text-xl font-bold font-mono text-rose-500">
              {summary?.absent_count ?? 0}
            </div>
            <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Kelmaganlar
            </div>
          </div>
        </div>

        {/* Chart + Top/Bottom Rankings */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="surface-card p-5 lg:col-span-2">
            <div className="mb-4">
              <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Haftalik davomat dinamikasi
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Barcha maktablar kesimida o‘z vaqtida va kechikishlar
              </p>
            </div>
            <div className="h-64 w-full">
              {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} barGap={4}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(113,113,122,0.18)" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: '#71717a', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#71717a', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        background: '#18181c',
                        border: '1px solid rgba(255,255,255,0.1)',
                        borderRadius: '10px',
                        color: '#f4f4f5',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="keldi" name="O‘z vaqtida" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="kechikdi" name="Kechikdi" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  Haftalik ma’lumotlar hozircha mavjud emas
                </div>
              )}
            </div>
          </div>

          <div className="surface-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Maktablar reytingi
              </h2>
              <button
                onClick={() => onNavigate('schools')}
                className="text-xs font-medium cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                Barchasi
              </button>
            </div>
            <div className="space-y-2">
              {ranked.slice(0, 6).map((sc, i) => (
                <div
                  key={sc.id}
                  className="surface-elevated px-3 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-xs font-mono font-bold w-5 text-center" style={{ color: 'var(--text-muted)' }}>
                      {i + 1}
                    </span>
                    <span className="text-xs font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                      {sc.name}
                    </span>
                  </div>
                  <span className="text-xs font-bold font-mono text-sky-500">
                    {sc.attendance_rate ?? 0}%
                  </span>
                </div>
              ))}
              {ranked.length === 0 && (
                <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  Maktablar mavjud emas
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }

  // 3. SCHOOL ADMIN (/school) — My School Daily Operations Dashboard
  const todayStats = [
    { label: 'O‘z vaqtida', value: summary?.on_time_count ?? 0, icon: CheckCircle2, color: '#10b981' },
    { label: 'Kechikdi', value: summary?.late_count ?? 0, icon: AlertTriangle, color: '#f59e0b' },
    { label: 'Kelmadi', value: summary?.absent_count ?? 0, icon: UserX, color: '#f43f5e' },
    { label: 'Jami o‘quvchi', value: summary?.total_students ?? stats?.students_count ?? 0, icon: GraduationCap, color: '#6366f1' },
  ]

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {todayStats.map((item) => {
          const Icon = item.icon
          return (
            <div key={item.label} className="surface-card p-5 flex items-center gap-3.5">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: `${item.color}1a`, color: item.color }}
              >
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <div className="text-2xl font-bold font-mono" style={{ color: 'var(--text-primary)' }}>
                  {item.value}
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {item.label}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Quick Actions for School Admin */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            title: 'Maktab Sinflari',
            desc: 'Sinflar qo‘shing va har bir sinfning kirish/chiqish vaqtini belgilang',
            icon: SchoolIcon,
            color: '#6366f1',
            tab: 'classes' as const,
          },
          {
            title: 'Davomat Statistikasi',
            desc: 'Bugungi 1 kirish / 1 chiqish va kelmaganlar hisoboti',
            icon: UserCheck,
            color: '#10b981',
            tab: 'attendance' as const,
          },
          {
            title: 'Jonli Kamera',
            desc: 'Maktab darvozasiga ulangan kameralar holatini kuzating',
            icon: Camera,
            color: '#0ea5e9',
            tab: 'live_camera' as const,
          },
        ].map((q) => {
          const Icon = q.icon
          return (
            <button
              key={q.title}
              onClick={() => onNavigate(q.tab)}
              className="surface-card surface-card-hover p-5 text-left flex items-start gap-3.5 cursor-pointer"
            >
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: `${q.color}1a`, color: q.color }}
              >
                <Icon className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {q.title}
                </div>
                <div className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {q.desc}
                </div>
              </div>
            </button>
          )
        })}
      </div>

      {/* Recent School Gate Entries */}
      <div className="surface-card overflow-hidden">
        <div
          className="px-5 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Bugungi darvoza holati
          </h2>
          <button
            onClick={() => onNavigate('attendance')}
            className="text-xs font-medium cursor-pointer"
            style={{ color: 'var(--accent)' }}
          >
            Barchasini ko‘rish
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
              {(summary?.rows || []).slice(0, 8).map((row) => (
                <tr key={row.student_id} className="border-t" style={{ borderColor: 'var(--border-subtle)' }}>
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
                  <td colSpan={5} className="px-5 py-8 text-center" style={{ color: 'var(--text-muted)' }}>
                    Bugun hali o‘quvchilar qayd etilmagan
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
