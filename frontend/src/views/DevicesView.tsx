import { useState, type FormEvent } from 'react'
import { Check, Copy, Plus, Trash2, X } from 'lucide-react'
import { api } from '../lib/api'
import type { Device, School } from '../types'
import { StatusBadge } from '../components/StatusBadge'

interface DevicesViewProps {
  devices: Device[]
  schools: School[]
  canEdit: boolean
  isSchoolAdmin: boolean
  onReload: () => void
}

export function DevicesView({
  devices,
  schools,
  canEdit,
  isSchoolAdmin,
  onReload,
}: DevicesViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    school_id: schools[0]?.id || '',
    name: '',
    device_type: 'AI_CAMERA' as Device['device_type'],
    direction: 'BIDIRECTIONAL' as Device['direction'],
    ip_address: '',
    location_description: '',
  })

  function copyToken(dev: Device) {
    navigator.clipboard.writeText(dev.device_token)
    setCopiedId(dev.id)
    setTimeout(() => setCopiedId(null), 1500)
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      await api.createDevice({
        ...form,
        school_id: isSchoolAdmin ? undefined : form.school_id || schools[0]?.id,
      })
      setForm({
        school_id: schools[0]?.id || '',
        name: '',
        device_type: 'AI_CAMERA',
        direction: 'BIDIRECTIONAL',
        ip_address: '',
        location_description: '',
      })
      setOpen(false)
      onReload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xatolik yuz berdi')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(dev: Device) {
    if (!confirm(`"${dev.name}" qurilmasini o‘chirishni tasdiqlaysizmi?`)) return
    await api.deleteDevice(dev.id)
    onReload()
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          {devices.filter((d) => d.is_online).length} ta onlayn / {devices.length} ta jami qurilma
        </p>
        {canEdit && (
          <button
            onClick={() => {
              setForm((f) => ({ ...f, school_id: f.school_id || schools[0]?.id || '' }))
              setOpen(true)
            }}
            className="btn-primary"
          >
            <Plus className="w-4 h-4" />
            Kamera / Qurilma qo‘shish
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {devices.map((dev) => (
          <div key={dev.id} className="surface-card surface-card-hover p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                    {dev.name}
                  </span>
                  <StatusBadge status={dev.is_online ? 'ONLINE' : 'OFFLINE'} />
                </div>
                <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                  {dev.school_name || 'Maktab'} · {dev.device_type} · {dev.direction}
                </div>
              </div>
              {canEdit && (
                <button
                  onClick={() => handleDelete(dev)}
                  className="p-1.5 rounded-lg hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer shrink-0"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="surface-elevated p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  X-Device-Token
                </div>
                <div className="text-xs font-mono truncate mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {dev.device_token}
                </div>
              </div>
              <button onClick={() => copyToken(dev)} className="btn-secondary !p-2 shrink-0" title="Nusxa olish">
                {copiedId === dev.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>

            <div className="text-[11px] flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
              <span>{dev.ip_address || 'IP ko‘rsatilmagan'}</span>
              <span>{dev.last_heartbeat ? dev.last_heartbeat.replace('T', ' ').slice(0, 19) : 'Signal yo‘q'}</span>
            </div>
          </div>
        ))}
        {devices.length === 0 && (
          <div className="surface-card p-10 text-center text-xs md:col-span-2" style={{ color: 'var(--text-muted)' }}>
            Hozircha kameralar qo‘shilmagan
          </div>
        )}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="surface-card w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                Yangi kamera / turniket
              </h3>
              <button onClick={() => setOpen(false)} className="p-1 cursor-pointer" style={{ color: 'var(--text-muted)' }}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              {!isSchoolAdmin && (
                <select className="input-field" value={form.school_id} onChange={(e) => setForm({ ...form, school_id: e.target.value })}>
                  {schools.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}
              <input className="input-field" placeholder="Nomi (masalan: Asosiy darvoza)" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <div className="grid grid-cols-2 gap-3">
                <select className="input-field" value={form.device_type} onChange={(e) => setForm({ ...form, device_type: e.target.value as Device['device_type'] })}>
                  <option value="AI_CAMERA">AI Kamera</option>
                  <option value="TURNSTILE">Turniket</option>
                  <option value="EDGE_BOX">Edge Box</option>
                  <option value="MANUAL_APP">Qo‘lda</option>
                </select>
                <select className="input-field" value={form.direction} onChange={(e) => setForm({ ...form, direction: e.target.value as Device['direction'] })}>
                  <option value="BIDIRECTIONAL">Kirish + Chiqish</option>
                  <option value="IN">Faqat kirish</option>
                  <option value="OUT">Faqat chiqish</option>
                </select>
              </div>
              <input className="input-field" placeholder="IP manzil (ixtiyoriy)" value={form.ip_address} onChange={(e) => setForm({ ...form, ip_address: e.target.value })} />
              <input className="input-field" placeholder="Joylashuv tavsifi" value={form.location_description} onChange={(e) => setForm({ ...form, location_description: e.target.value })} />
              {error && <div className="text-xs text-rose-400">{error}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setOpen(false)} className="btn-secondary">
                  Bekor qilish
                </button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? 'Saqlanmoqda...' : 'Qo‘shish'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
