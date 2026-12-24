import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, Camera, Clock, Copy, Check, Plus, RefreshCw, Trash2, X } from 'lucide-react'
import { api } from '../lib/api'
import type { Device, School } from '../types'

interface SchoolCamerasPanelProps {
  school: School
  onBack: () => void
  canEdit?: boolean
}

type DeviceLogsResponse = Awaited<ReturnType<typeof api.getDeviceLogs>>

export function SchoolCamerasPanel({ school, onBack, canEdit = true }: SchoolCamerasPanelProps) {
  const [devices, setDevices] = useState<Device[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [saving, setSaving] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [form, setForm] = useState<{
    name: string
    device_type: Device['device_type']
    direction: Device['direction']
    ip_address: string
    location_description: string
  }>({
    name: '',
    device_type: 'AI_CAMERA',
    direction: 'BIDIRECTIONAL',
    ip_address: '',
    location_description: '',
  })

  const [logsDevice, setLogsDevice] = useState<Device | null>(null)
  const [logsHours, setLogsHours] = useState<number>(24)
  const [logsData, setLogsData] = useState<DeviceLogsResponse | null>(null)
  const [logsLoading, setLogsLoading] = useState(false)

  async function loadDevices() {
    setLoading(true)
    setError('')
    try {
      const list = await api.getDevices(school.id)
      setDevices(list)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kameralarni yuklashda xatolik')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadDevices()
  }, [school.id])

  async function handleCreate(e: FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) return
    setSaving(true)
    setError('')
    try {
      await api.createDevice({
        school_id: school.id,
        name: form.name.trim(),
        device_type: form.device_type,
        direction: form.direction,
        ip_address: form.ip_address.trim() || undefined,
        location_description: form.location_description.trim() || undefined,
      })
      setForm({
        name: '',
        device_type: 'AI_CAMERA',
        direction: 'BIDIRECTIONAL',
        ip_address: '',
        location_description: '',
      })
      setShowAdd(false)
      await loadDevices()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kamera qo‘shishda xatolik')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(dev: Device) {
    if (!window.confirm(`"${dev.name}" kamerasini o‘chirishni tasdiqlaysizmi?`)) return
    try {
      await api.deleteDevice(dev.id)
      setDevices((prev) => prev.filter((d) => d.id !== dev.id))
      if (logsDevice?.id === dev.id) {
        setLogsDevice(null)
        setLogsData(null)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'O‘chirishda xatolik')
    }
  }

  async function openLogs(dev: Device, hours = logsHours) {
    setLogsDevice(dev)
    setLogsHours(hours)
    setLogsLoading(true)
    try {
      const res = await api.getDeviceLogs(dev.id, hours, 100)
      setLogsData(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tarixni yuklashda xatolik')
    } finally {
      setLogsLoading(false)
    }
  }

  async function copyToken(dev: Device) {
    try {
      await navigator.clipboard.writeText(dev.device_token)
      setCopiedId(dev.id)
      setTimeout(() => setCopiedId(null), 1800)
    } catch {
      /* ignore */
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 overflow-y-auto p-6 view-animate"
      style={{ background: 'var(--bg-app)' }}
    >
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button onClick={onBack} className="btn-secondary !w-fit">
              <ArrowLeft className="w-4 h-4" />
              Orqaga
            </button>
            <div>
              <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                {school.name} — Kameralar va qurilmalar
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Maktabga biriktirilgan AI kameralar, turniketlar va oxirgi 24 soatlik kirish-chiqish tarixi
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => void loadDevices()} className="btn-secondary !w-fit">
              <RefreshCw className="w-4 h-4" />
              Yangilash
            </button>
            {canEdit && (
              <button onClick={() => setShowAdd((v) => !v)} className="btn-primary !w-fit">
                {showAdd ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                {showAdd ? 'Yopish' : 'Kamera qo‘shish'}
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-400">
            {error}
          </div>
        )}

        {showAdd && canEdit && (
          <form onSubmit={handleCreate} className="surface-card p-5 space-y-4">
            <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Yangi kamera / turniket qo‘shish ({school.name})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  Qurilma nomi *
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Masalan: Asosiy kirish kamerasi"
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  IP manzil (ixtiyoriy)
                </label>
                <input
                  value={form.ip_address}
                  onChange={(e) => setForm((f) => ({ ...f, ip_address: e.target.value }))}
                  placeholder="192.168.1.50"
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  Qurilma turi
                </label>
                <select
                  value={form.device_type}
                  onChange={(e) => setForm((f) => ({ ...f, device_type: e.target.value as Device['device_type'] }))}
                  className="input-field"
                >
                  <option value="AI_CAMERA">AI Kamera</option>
                  <option value="TURNSTILE">Turniket</option>
                  <option value="FACE_TERMINAL">Face ID Terminal</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  Yo‘nalishi
                </label>
                <select
                  value={form.direction}
                  onChange={(e) => setForm((f) => ({ ...f, direction: e.target.value as Device['direction'] }))}
                  className="input-field"
                >
                  <option value="BIDIRECTIONAL">Kirish va chiqish (avtomatik)</option>
                  <option value="IN">Faqat kirish</option>
                  <option value="OUT">Faqat chiqish</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  Joylashuv tavsifi
                </label>
                <input
                  value={form.location_description}
                  onChange={(e) => setForm((f) => ({ ...f, location_description: e.target.value }))}
                  placeholder="Masalan: Bosh darvoza, chap tomon"
                  className="input-field"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary !w-fit">
                Bekor qilish
              </button>
              <button type="submit" disabled={saving} className="btn-primary !w-fit">
                {saving ? 'Saqlanmoqda...' : 'Qo‘shish'}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="surface-card p-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            Kameralar yuklanmoqda...
          </div>
        ) : devices.length === 0 ? (
          <div className="surface-card p-10 text-center space-y-2">
            <Camera className="w-8 h-8 mx-auto opacity-40" />
            <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
              Bu maktabga hali kamera qo‘shilmagan
            </p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              “Kamera qo‘shish” tugmasi orqali qurilma yarating va `device_token` ni oling.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {devices.map((dev) => (
              <div key={dev.id} className="surface-card p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full ${dev.is_online ? 'bg-emerald-500' : 'bg-rose-500'}`}
                      />
                      <h4 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {dev.name}
                      </h4>
                    </div>
                    <p className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                      {dev.device_type} · {dev.direction} {dev.ip_address ? `· ${dev.ip_address}` : ''}
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      dev.is_online
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-rose-500/15 text-rose-400'
                    }`}
                  >
                    {dev.is_online ? 'Online' : 'Offline'}
                  </span>
                </div>

                {dev.location_description && (
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {dev.location_description}
                  </p>
                )}

                <div className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-mono" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span className="truncate flex-1" style={{ color: 'var(--text-muted)' }}>
                    {dev.device_token}
                  </span>
                  <button
                    onClick={() => void copyToken(dev)}
                    className="shrink-0 opacity-80 hover:opacity-100"
                    title="Tokenni nusxalash"
                  >
                    {copiedId === dev.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button onClick={() => void openLogs(dev, 24)} className="btn-secondary !w-fit text-xs">
                    <Clock className="w-3.5 h-3.5" />
                    Oxirgi 24 soat
                  </button>
                  {canEdit && (
                    <button
                      onClick={() => void handleDelete(dev)}
                      className="btn-secondary !w-fit text-xs text-rose-400 hover:text-rose-300"
                      title="Kamerani o‘chirish"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {logsDevice && (
          <div className="surface-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  {logsDevice.name} — Oxirgi {logsHours} soatlik tarix
                </h3>
                {logsData && (
                  <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    Jami: {logsData.summary.total_events} · Kirish: {logsData.summary.entries} · Chiqish: {logsData.summary.exits} · Kechikish: {logsData.summary.lates} · O‘quvchilar: {logsData.summary.unique_students}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {[24, 48, 168].map((h) => (
                  <button
                    key={h}
                    onClick={() => void openLogs(logsDevice, h)}
                    className={logsHours === h ? 'btn-primary !w-fit !py-1 !px-2.5 text-xs' : 'btn-secondary !w-fit !py-1 !px-2.5 text-xs'}
                  >
                    {h === 168 ? '7 kun' : `${h} soat`}
                  </button>
                ))}
                <button
                  onClick={() => {
                    setLogsDevice(null)
                    setLogsData(null)
                  }}
                  className="btn-secondary !w-fit !p-1.5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {logsLoading ? (
              <p className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>
                Yuklanmoqda...
              </p>
            ) : !logsData || logsData.logs.length === 0 ? (
              <p className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>
                Bu oraliqda hodisalar qayd etilmagan.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                      <th className="py-2 pr-3">O‘quvchi</th>
                      <th className="py-2 pr-3">Sinf</th>
                      <th className="py-2 pr-3">Hodisa</th>
                      <th className="py-2 pr-3">Holat</th>
                      <th className="py-2 pr-3">Aniqlik</th>
                      <th className="py-2">Vaqt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logsData.logs.map((row) => (
                      <tr key={row.id} className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                        <td className="py-2 pr-3 font-medium" style={{ color: 'var(--text-primary)' }}>
                          {row.student_name}
                        </td>
                        <td className="py-2 pr-3" style={{ color: 'var(--text-muted)' }}>{row.class_name}</td>
                        <td className="py-2 pr-3">{row.event_type}</td>
                        <td className="py-2 pr-3">{row.status}</td>
                        <td className="py-2 pr-3">{row.confidence != null ? `${Math.round(row.confidence * 100)}%` : '—'}</td>
                        <td className="py-2 font-mono" style={{ color: 'var(--text-muted)' }}>
                          {row.event_time.replace('T', ' ').slice(0, 19)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
