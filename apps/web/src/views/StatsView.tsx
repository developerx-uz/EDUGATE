import { useEffect, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { BarChart3, Clock, School, Users, CheckCircle2, AlertTriangle } from 'lucide-react'
import { api } from '../lib/api'
import type { DashboardStats, WeeklyStatPoint } from '../types'

interface StatsViewProps {
  stats: DashboardStats | null
  weekly: WeeklyStatPoint[]
}

export function StatsView({ stats, weekly }: StatsViewProps) {
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('weekly')
  const [summary, setSummary] = useState<Awaited<ReturnType<typeof api.getReportsSummary>> | null>(null)
  const [loading, setLoading] = useState(true)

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

  const cards = [
    { label: 'Maktablar', value: stats?.schools_count ?? 0, icon: School, color: 'text-indigo-400' },
    { label: 'Jami o‘quvchilar', value: summary?.total_students ?? stats?.students_count ?? 0, icon: Users, color: 'text-sky-400' },
    { label: 'Davomat foizi', value: `${summary?.attendance_rate ?? 0}%`, icon: BarChart3, color: 'text-emerald-400' },
    { label: 'Vaqtida kelgan', value: summary?.on_time ?? 0, icon: CheckCircle2, color: 'text-emerald-400' },
    { label: 'Kechikkanlar', value: summary?.late ?? 0, icon: Clock, color: 'text-amber-400' },
    { label: 'Erta ketganlar', value: summary?.early_leave ?? 0, icon: AlertTriangle, color: 'text-rose-400' },
  ]

  return (
    <div className="space-y-4 view-animate">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {[
            { key: 'daily' as const, label: 'Bugun' },
            { key: 'weekly' as const, label: 'Haftalik' },
            { key: 'monthly' as const, label: 'Oylik' },
          ].map((item) => (
            <button
              key={item.key}
              onClick={() => setPeriod(item.key)}
              className={
                period === item.key
                  ? 'btn-primary !w-fit !py-1.5 !px-3.5 text-xs'
                  : 'btn-secondary !w-fit !py-1.5 !px-3.5 text-xs'
              }
            >
              {item.label}
            </button>
          ))}
        </div>
        {summary && (
          <p className="text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
            {summary.start_date} — {summary.end_date}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        {cards.map((c) => {
          const Icon = c.icon
          return (
            <div key={c.label} className="surface-card p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {c.label}
                </span>
                <Icon className={`w-4 h-4 ${c.color}`} />
              </div>
              <div className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                {loading && c.label !== 'Maktablar' ? '...' : c.value}
              </div>
            </div>
          )
        })}
      </div>

      <div className="surface-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Oxirgi 7 kunlik davomat dinamikasi
          </h3>
          <div className="flex items-center gap-3 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" /> Vaqtida
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" /> Kechikkan
            </span>
          </div>
        </div>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weekly}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
              <XAxis dataKey="day_name" stroke="#94a3b8" fontSize={12} />
              <YAxis stroke="#94a3b8" fontSize={12} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  background: '#111827',
                  border: '1px solid rgba(148,163,184,0.2)',
                  borderRadius: '10px',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="on_time" name="Vaqtida" fill="#10b981" radius={[6, 6, 0, 0]} />
              <Bar dataKey="late" name="Kechikkan" fill="#f59e0b" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="surface-card p-4 flex items-center justify-between">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Jami kirish signallari ({period})
            </span>
            <span className="text-lg font-bold text-emerald-400">{summary.entries}</span>
          </div>
          <div className="surface-card p-4 flex items-center justify-between">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Jami chiqish signallari ({period})
            </span>
            <span className="text-lg font-bold text-sky-400">{summary.exits}</span>
          </div>
        </div>
      )}
    </div>
  )
}
