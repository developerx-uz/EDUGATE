import { useEffect, useMemo, useState } from 'react'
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
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Filter,
  School as SchoolIcon,
  UserCheck,
  Users,
} from 'lucide-react'
import { api } from '../lib/api'
import type { DashboardStats, School, WeeklyStatPoint } from '../types'

interface StatsViewProps {
  stats: DashboardStats | null
  weekly: WeeklyStatPoint[]
  schools: School[]
}

type RatingTier = 'all' | 'green' | 'yellow' | 'red' | 'unrated'

const WEEKDAYS_UZ = [
  'Yakshanba',
  'Dushanba',
  'Seshanba',
  'Chorshanba',
  'Payshanba',
  'Juma',
  'Shanba',
]

function getSchoolTier(sc: School): {
  key: 'green' | 'yellow' | 'red' | 'unrated'
  label: string
  color: string
  bg: string
} {
  if ((sc.students_count ?? 0) === 0 || (sc.devices_count ?? 0) === 0) {
    return { key: 'unrated', label: 'Ma’lumot yo‘q', color: '#94a3b8', bg: 'rgba(148,163,184,0.14)' }
  }
  const rate = sc.attendance_rate ?? 0
  if (rate >= 90) {
    return { key: 'green', label: 'Yashil', color: '#10b981', bg: 'rgba(16,185,129,0.14)' }
  }
  if (rate >= 75) {
    return { key: 'yellow', label: 'Sariq', color: '#f59e0b', bg: 'rgba(245,158,11,0.14)' }
  }
  return { key: 'red', label: 'Qizil', color: '#f43f5e', bg: 'rgba(244,63,94,0.14)' }
}

function useLiveClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(t)
  }, [])
  return now
}

export function StatsView({ stats, weekly, schools }: StatsViewProps) {
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily')
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>('ALL')
  const [tierFilter, setTierFilter] = useState<RatingTier>('all')
  const [summary, setSummary] = useState<Awaited<ReturnType<typeof api.getReportsSummary>> | null>(null)
  const [loading, setLoading] = useState(true)
  const now = useLiveClock()

  useEffect(() => {
    let alive = true
    setLoading(true)
    api
      .getReportsSummary(period)
      .then((res) => {
        if (alive) setSummary(res)
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [period])

  const filteredSchools = useMemo(() => {
    if (selectedSchoolId === 'ALL') return schools
    return schools.filter((s) => s.id === selectedSchoolId)
  }, [schools, selectedSchoolId])

  const ratedSchools = useMemo(() => {
    return [...filteredSchools]
      .map((sc) => ({ ...sc, tier: getSchoolTier(sc) }))
      .sort((a, b) => {
        if (a.tier.key === 'unrated' && b.tier.key !== 'unrated') return 1
        if (a.tier.key !== 'unrated' && b.tier.key === 'unrated') return -1
        return (b.attendance_rate ?? 0) - (a.attendance_rate ?? 0)
      })
  }, [filteredSchools])

  const tierCounts = useMemo(() => {
    const c = { green: 0, yellow: 0, red: 0, unrated: 0 }
    for (const s of ratedSchools) c[s.tier.key] += 1
    return c
  }, [ratedSchools])

  const visibleSchools = ratedSchools.filter((s) => tierFilter === 'all' || s.tier.key === tierFilter)

  const schoolChartData = useMemo(() => {
    return filteredSchools.slice(0, 26).map((sc) => {
      const total = sc.students_count ?? 0
      const present = sc.present_today_count ?? 0
      return {
        name: sc.name.length > 14 ? `${sc.name.slice(0, 12)}…` : sc.name,
        kelgan: present,
        kelmagan: Math.max(0, total - present),
      }
    })
  }, [filteredSchools])

  const selectedSchool = selectedSchoolId === 'ALL' ? null : schools.find((s) => s.id === selectedSchoolId) || null
  const totalStudents = selectedSchool ? (selectedSchool.students_count ?? 0) : (summary?.total_students ?? stats?.students_count ?? 0)
  const totalTeachers = selectedSchool ? (selectedSchool.teachers_count ?? 0) : (stats?.teachers_count ?? 0)
  const totalDevices = selectedSchool ? (selectedSchool.devices_count ?? 0) : (stats?.devices_count ?? 0)
  const onlineDevices = selectedSchool ? (selectedSchool.online_devices_count ?? 0) : (stats?.online_devices_count ?? 0)
  const boysCount = selectedSchool ? '—' : (stats?.boys_count ?? 0)
  const girlsCount = selectedSchool ? '—' : (stats?.girls_count ?? 0)
  const presentVal = selectedSchool ? (selectedSchool.present_today_count ?? 0) : (summary?.unique_students_attended ?? 0)
  const rateVal = selectedSchool ? (selectedSchool.attendance_rate ?? 0) : (summary?.attendance_rate ?? 0)

  const kpiCards = [
    { label: 'Maktablar', value: String(filteredSchools.length), color: '#818cf8', icon: SchoolIcon },
    { label: 'Jami o‘quvchilar', value: String(totalStudents), color: '#38bdf8', icon: Users },
    { label: 'O‘qituvchilar', value: String(totalTeachers), color: '#a78bfa', icon: UserCheck },
    { label: 'O‘g‘il bolalar', value: String(boysCount), color: '#60a5fa', icon: Users },
    { label: 'Qiz bolalar', value: String(girlsCount), color: '#f472b6', icon: Users },
    { label: 'Davomat %', value: `${rateVal}%`, color: '#10b981', icon: CheckCircle2 },
    { label: 'Kelganlar', value: String(presentVal), color: '#34d399', icon: CheckCircle2 },
    { label: 'Kechikkanlar', value: String(summary?.late ?? 0), color: '#f59e0b', icon: Clock },
    { label: 'Erta ketganlar', value: String(summary?.early_leave ?? 0), color: '#f43f5e', icon: AlertTriangle },
    { label: 'Kameralar', value: `${onlineDevices}/${totalDevices}`, color: '#0ea5e9', icon: Camera },
  ]

  const dateStr = now.toISOString().slice(0, 10)
  const weekdayStr = WEEKDAYS_UZ[now.getDay()]
  const timeStr = now.toTimeString().slice(0, 8)

  return (
    <div className="space-y-4 view-animate">
      {/* Top Filter Bar + Live Date/Time Widget */}
      <div
        className="surface-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        style={{
          background:
            'linear-gradient(135deg, rgba(99,102,241,0.12) 0%, rgba(14,165,233,0.05) 55%, var(--bg-surface) 100%)',
        }}
      >
        <div className="space-y-2.5 flex-1">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            <Filter className="w-3 h-3" />
            Filtrlar
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedSchoolId}
              onChange={(e) => setSelectedSchoolId(e.target.value)}
              className="input-field !w-auto min-w-[200px] !py-1.5 text-xs"
            >
              <option value="ALL">Barcha maktablar ({schools.length})</option>
              {schools.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.name}
                </option>
              ))}
            </select>

            <div className="inline-flex p-1 rounded-xl border" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
              {[
                { key: 'daily' as const, label: 'Bugun' },
                { key: 'weekly' as const, label: 'Haftalik' },
                { key: 'monthly' as const, label: 'Oylik' },
              ].map((item) => (
                <button
                  key={item.key}
                  onClick={() => setPeriod(item.key)}
                  className="px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition"
                  style={{
                    background: period === item.key ? 'var(--accent)' : 'transparent',
                    color: period === item.key ? '#fff' : 'var(--text-secondary)',
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Live Date & Clock Card */}
        <div
          className="rounded-xl border px-4 py-2.5 flex flex-col gap-1 shrink-0"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
            <Calendar className="w-3.5 h-3.5 text-indigo-400" />
            <span className="font-mono">{dateStr}</span>
            <span style={{ color: 'var(--text-muted)' }}>{weekdayStr}</span>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono" style={{ color: 'var(--text-secondary)' }}>
            <Clock className="w-3.5 h-3.5 text-emerald-400" />
            <span>{timeStr}</span>
            <span className="text-[10px] opacity-60">Asia/Tashkent</span>
          </div>
        </div>
      </div>

      {/* 10 Dense KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-10 gap-2.5">
        {kpiCards.map((c) => {
          const Icon = c.icon
          return (
            <div key={c.label} className="surface-card p-3 space-y-1.5 relative overflow-hidden">
              <div className="absolute inset-x-0 top-0 h-[2px]" style={{ background: c.color }} />
              <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                {c.label}
              </div>
              <div className="flex items-center gap-1.5">
                <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: c.color }} />
                <span className="text-sm font-bold font-mono truncate" style={{ color: c.color }}>
                  {loading && c.label === 'Davomat %' ? '…' : c.value}
                </span>
              </div>
            </div>
          )
        })}
      </div>

      {/* Main 2-column Analytics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: School Ratings (Green / Yellow / Red / Unrated) */}
        <div className="surface-card p-4 space-y-3 lg:col-span-5 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Maktablar reytingi
            </h3>
            <span className="text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
              {ratedSchools.length} ta
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { key: 'all' as const, label: `Hammasi (${ratedSchools.length})`, dot: '#6366f1' },
              { key: 'green' as const, label: `Yashil (${tierCounts.green})`, dot: '#10b981' },
              { key: 'yellow' as const, label: `Sariq (${tierCounts.yellow})`, dot: '#f59e0b' },
              { key: 'red' as const, label: `Qizil (${tierCounts.red})`, dot: '#f43f5e' },
              { key: 'unrated' as const, label: `Yangi (${tierCounts.unrated})`, dot: '#94a3b8' },
            ].map((f) => (
              <button
                key={f.key}
                onClick={() => setTierFilter(f.key)}
                className="px-2 py-1 rounded-lg text-[10px] font-medium border cursor-pointer transition inline-flex items-center gap-1"
                style={{
                  background: tierFilter === f.key ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                  borderColor: tierFilter === f.key ? 'var(--accent)' : 'var(--border-subtle)',
                  color: tierFilter === f.key ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: f.dot }} />
                {f.label}
              </button>
            ))}
          </div>

          <div className="overflow-y-auto max-h-[380px] divide-y flex-1" style={{ borderColor: 'var(--border-subtle)' }}>
            {visibleSchools.length === 0 ? (
              <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Bu toifada maktablar topilmadi
              </div>
            ) : (
              visibleSchools.map((sc) => (
                <div key={sc.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {sc.name}
                    </div>
                    <div className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                      {sc.students_count ?? 0} o‘quvchi · {sc.online_devices_count ?? 0}/{sc.devices_count ?? 0} cam
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-mono font-bold" style={{ color: sc.tier.color }}>
                      {sc.tier.key === 'unrated' ? '—' : `${sc.attendance_rate ?? 0}%`}
                    </span>
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                      style={{ background: sc.tier.bg, color: sc.tier.color }}
                    >
                      {sc.tier.label}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: Per-school Stacked Chart + 7-day Trend */}
        <div className="space-y-4 lg:col-span-7">
          <div className="surface-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Maktablar kesimida davomat
              </h3>
              <div className="flex items-center gap-3 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-emerald-500" /> Kelgan
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-rose-500" /> Kelmagan
                </span>
              </div>
            </div>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={schoolChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} interval={0} />
                  <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      background: '#0f172a',
                      border: '1px solid rgba(148,163,184,0.2)',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="kelgan" name="Kelgan" stackId="a" fill="#10b981" radius={[0, 0, 4, 4]} />
                  <Bar dataKey="kelmagan" name="Kelmagan" stackId="a" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="surface-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Oxirgi 7 kunlik davomat dinamikasi
              </h3>
              <div className="flex items-center gap-3 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-emerald-500" /> Vaqtida
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-amber-500" /> Kechikkan
                </span>
              </div>
            </div>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weekly}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="day_name" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      background: '#0f172a',
                      border: '1px solid rgba(148,163,184,0.2)',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="on_time" name="Vaqtida" fill="#10b981" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="late" name="Kechikkan" fill="#f59e0b" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
