import { useMemo, useState } from 'react'
import { AlertTriangle, Camera, CheckCircle2, Clock, RefreshCw, Search, WifiOff, X } from 'lucide-react'
import { api } from '../lib/api'
import type { Device } from '../types'

interface CameraMonitorViewProps {
  devices: Device[]
  onReload: () => void
}

type StatusFilter = 'all' | 'online' | 'offline' | 'never'
type DeviceLogsResponse = Awaited<ReturnType<typeof api.getDeviceLogs>>

function getDiagnosis(d: Device): {
  status: 'online' | 'offline' | 'never'
  label: string
  reason: string
  color: string
  bg: string
} {
  if (d.is_online) {
    return {
      status: 'online',
      label: 'Ishlamoqda',
      reason: 'Signal barqaror qabul qilinmoqda',
      color: '#10b981',
      bg: 'rgba(16,185,129,0.14)',
    }
  }
  if (!d.last_heartbeat) {
    return {
      status: 'never',
      label: 'Ulanmagan',
      reason: 'Xatolik: qurilmadan hali birinchi signal (heartbeat) kelmagan — token yoki tarmoqni tekshiring',
      color: '#f59e0b',
      bg: 'rgba(245,158,11,0.14)',
    }
  }
  const diffMin = Math.max(
    1,
    Math.floor((Date.now() - new Date(d.last_heartbeat).getTime()) / 60000),
  )
  const ageText = diffMin >= 60 ? `${Math.floor(diffMin / 60)} soat ${diffMin % 60} daqiqa` : `${diffMin} daqiqa`
  return {
    status: 'offline',
    label: 'Ishlamayapti',
    reason: `Signal uzilgan (${ageText} oldin) — svet, internet yoki Edge servisi to‘xtagan bo‘lishi mumkin`,
    color: '#f43f5e',
    bg: 'rgba(244,63,94,0.14)',
  }
}

export function CameraMonitorView({ devices, onReload }: CameraMonitorViewProps) {
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [search, setSearch] = useState('')
  const [logsDevice, setLogsDevice] = useState<Device | null>(null)
  const [logsData, setLogsData] = useState<DeviceLogsResponse | null>(null)
  const [logsLoading, setLogsLoading] = useState(false)

  const enriched = useMemo(() => devices.map((d) => ({ device: d, diag: getDiagnosis(d) })), [devices])

  const counts = useMemo(() => {
    let online = 0
    let offline = 0
    let never = 0
    for (const item of enriched) {
      if (item.diag.status === 'online') online += 1
      else if (item.diag.status === 'offline') offline += 1
      else never += 1
    }
    return { total: enriched.length, online, offline, never }
  }, [enriched])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return enriched.filter(({ device, diag }) => {
      if (filter !== 'all' && diag.status !== filter) return false
      if (!q) return true
      return (
        device.name.toLowerCase().includes(q) ||
        (device.school_name || '').toLowerCase().includes(q) ||
        (device.ip_address || '').toLowerCase().includes(q)
      )
    })
  }, [enriched, filter, search])

  async function openLogs(dev: Device) {
    setLogsDevice(dev)
    setLogsLoading(true)
    try {
      const res = await api.getDeviceLogs(dev.id, 24, 100)
      setLogsData(res)
    } catch {
      setLogsData(null)
    } finally {
      setLogsLoading(false)
    }
  }

  return (
    <div className="space-y-4 view-animate">
      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Jami kameralar', value: counts.total, color: '#6366f1', icon: Camera },
          { label: 'Ishlayotgan (Online)', value: counts.online, color: '#10b981', icon: CheckCircle2 },
          { label: 'Ishlamayotgan (Offline)', value: counts.offline, color: '#f43f5e', icon: WifiOff },
          { label: 'Ulanmagan / Xatolik', value: counts.never, color: '#f59e0b', icon: AlertTriangle },
        ].map((c) => {
          const Icon = c.icon
          return (
            <div key={c.label} className="surface-card p-4 flex items-center justify-between relative overflow-hidden">
              <div className="absolute inset-x-0 top-0 h-[2px]" style={{ background: c.color }} />
              <div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {c.label}
                </div>
                <div className="text-2xl font-bold font-mono mt-1" style={{ color: c.color }}>
                  {c.value}
                </div>
              </div>
              <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: `${c.color}1a`, color: c.color }}>
                <Icon className="w-4 h-4" />
              </div>
            </div>
          )
        })}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative min-w-[220px] max-w-sm flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Kamera, maktab yoki IP bo‘yicha qidirish..."
              className="input-field !pl-9"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { key: 'all' as const, label: `Hammasi (${counts.total})` },
              { key: 'online' as const, label: `Online (${counts.online})` },
              { key: 'offline' as const, label: `Offline (${counts.offline})` },
              { key: 'never' as const, label: `Ulanmagan (${counts.never})` },
            ].map((item) => (
              <button
                key={item.key}
                onClick={() => setFilter(item.key)}
                className={
                  filter === item.key
                    ? 'btn-primary !w-fit !py-1.5 !px-3 text-xs'
                    : 'btn-secondary !w-fit !py-1.5 !px-3 text-xs'
                }
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <button onClick={onReload} className="btn-secondary !w-fit shrink-0 text-xs">
          <RefreshCw className="w-3.5 h-3.5" />
          Yangilash
        </button>
      </div>

      {/* Monitoring table (read-only; add/delete happens inside each school) */}
      <div className="surface-card overflow-hidden">
        {visible.length === 0 ? (
          <div className="p-10 text-center space-y-1.5">
            <Camera className="w-7 h-7 mx-auto opacity-40" />
            <p className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
              Kameralar topilmadi
            </p>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Kamera qo‘shish uchun: Maktablar & Login → [Maktab] → Kameralar
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                  <th className="px-4 py-3">Kamera</th>
                  <th className="px-4 py-3">Maktab</th>
                  <th className="px-4 py-3">Holat</th>
                  <th className="px-4 py-3">Xatolik / Diagnostika</th>
                  <th className="px-4 py-3">Oxirgi signal</th>
                  <th className="px-4 py-3 text-right">Tarix</th>
                </tr>
              </thead>
              <tbody>
                {visible.map(({ device, diag }) => (
                  <tr key={device.id} className="border-b last:border-b-0" style={{ borderColor: 'var(--border-subtle)' }}>
                    <td className="px-4 py-3">
                      <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {device.name}
                      </div>
                      <div className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                        {device.device_type} · {device.ip_address || 'IP yo‘q'}
                      </div>
                    </td>
                    <td className="px-4 py-3" style={{ color: 'var(--text-secondary)' }}>
                      {device.school_name || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                        style={{ background: diag.bg, color: diag.color }}
                      >
                        {diag.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[11px] max-w-sm" style={{ color: diag.status === 'online' ? 'var(--text-muted)' : diag.color }}>
                      {diag.reason}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {device.last_heartbeat ? device.last_heartbeat.replace('T', ' ').slice(0, 19) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => void openLogs(device)} className="btn-secondary !w-fit !py-1 !px-2.5 text-[11px] ml-auto">
                        <Clock className="w-3 h-3" />
                        24 soat
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {logsDevice && (
        <div className="surface-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                {logsDevice.name} — Oxirgi 24 soat
              </h3>
              {logsData && (
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Jami: {logsData.summary.total_events} · Kirish: {logsData.summary.entries} · Chiqish: {logsData.summary.exits} · Kechikish: {logsData.summary.lates}
                </p>
              )}
            </div>
            <button onClick={() => setLogsDevice(null)} className="btn-secondary !w-fit !p-1.5">
              <X className="w-4 h-4" />
            </button>
          </div>
          {logsLoading ? (
            <p className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>Yuklanmoqda...</p>
          ) : !logsData || logsData.logs.length === 0 ? (
            <p className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>Oxirgi 24 soatda hodisa qayd etilmagan.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                    <th className="py-2 pr-3">O‘quvchi</th>
                    <th className="py-2 pr-3">Sinf</th>
                    <th className="py-2 pr-3">Hodisa</th>
                    <th className="py-2 pr-3">Holat</th>
                    <th className="py-2">Vaqt</th>
                  </tr>
                </thead>
                <tbody>
                  {logsData.logs.map((row) => (
                    <tr key={row.id} className="border-b last:border-b-0" style={{ borderColor: 'var(--border-subtle)' }}>
                      <td className="py-2 pr-3 font-medium" style={{ color: 'var(--text-primary)' }}>{row.student_name}</td>
                      <td className="py-2 pr-3" style={{ color: 'var(--text-muted)' }}>{row.class_name}</td>
                      <td className="py-2 pr-3">{row.event_type}</td>
                      <td className="py-2 pr-3">{row.status}</td>
                      <td className="py-2 font-mono" style={{ color: 'var(--text-muted)' }}>{row.event_time.replace('T', ' ').slice(0, 19)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
