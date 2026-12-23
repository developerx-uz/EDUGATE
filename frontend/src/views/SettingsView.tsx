import { useEffect, useState, type FormEvent } from 'react'
import { Save } from 'lucide-react'
import { api } from '../lib/api'
import type { SystemSettings } from '../types'

interface SettingsViewProps {
  canEdit: boolean
}

export function SettingsView({ canEdit }: SettingsViewProps) {
  const [form, setForm] = useState<SystemSettings | null>(null)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    api.getSettings().then(setForm).catch(() => {})
  }, [])

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    if (!form) return
    setSaving(true)
    setMsg('')
    try {
      const updated = await api.updateSettings(form)
      setForm(updated)
      setMsg('Sozlamalar muvaffaqiyatli saqlandi.')
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Xatolik yuz berdi')
    } finally {
      setSaving(false)
    }
  }

  if (!form) {
    return (
      <div className="surface-card p-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
        Yuklanmoqda...
      </div>
    )
  }

  return (
    <form onSubmit={handleSave} className="surface-card p-6 max-w-2xl space-y-5">
      <div>
        <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
          Dars vaqtlari va bildirishnoma qoidalari
        </h2>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
          Kechikish, erta chiqish va takroriy signal filtrlari
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
            Dars boshlanish vaqti
          </label>
          <input
            type="time"
            disabled={!canEdit}
            className="input-field"
            value={form.school_start_time}
            onChange={(e) => setForm({ ...form, school_start_time: e.target.value })}
          />
        </div>
        <div>
          <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
            Dars tugash vaqti
          </label>
          <input
            type="time"
            disabled={!canEdit}
            className="input-field"
            value={form.school_end_time}
            onChange={(e) => setForm({ ...form, school_end_time: e.target.value })}
          />
        </div>
        <div>
          <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
            Kechikish chegarasi (daq.)
          </label>
          <input
            type="number"
            min={0}
            max={120}
            disabled={!canEdit}
            className="input-field"
            value={form.late_threshold_minutes}
            onChange={(e) => setForm({ ...form, late_threshold_minutes: Number(e.target.value) })}
          />
        </div>
        <div>
          <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
            Anti-passback / Debounce (daq.)
          </label>
          <input
            type="number"
            min={1}
            max={120}
            disabled={!canEdit}
            className="input-field"
            value={form.debounce_minutes}
            onChange={(e) => setForm({ ...form, debounce_minutes: Number(e.target.value) })}
          />
        </div>
      </div>

      <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
        {[
          { key: 'notify_entry' as const, label: 'Kirish haqida Telegram xabar yuborish' },
          { key: 'notify_late' as const, label: 'Kechikish haqida Telegram xabar yuborish' },
          { key: 'notify_exit' as const, label: 'Chiqish haqida Telegram xabar yuborish' },
        ].map((item) => (
          <label key={item.key} className="flex items-center gap-2.5 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={form[item.key]}
              onChange={(e) => setForm({ ...form, [item.key]: e.target.checked })}
              className="rounded accent-indigo-600"
            />
            {item.label}
          </label>
        ))}
      </div>

      {msg && <div className="text-xs text-emerald-500">{msg}</div>}

      {canEdit && (
        <div className="pt-2">
          <button type="submit" disabled={saving} className="btn-primary">
            <Save className="w-4 h-4" />
            {saving ? 'Saqlanmoqda...' : 'Saqlash'}
          </button>
        </div>
      )}
    </form>
  )
}
