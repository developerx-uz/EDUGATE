import { useEffect, useState, type FormEvent } from 'react'
import { Save, School as SchoolIcon } from 'lucide-react'
import { api } from '../lib/api'
import type { School, SystemSettings } from '../types'

interface SettingsViewProps {
  canEdit: boolean
  isSuperadmin: boolean
  schools: School[]
  userSchoolName?: string | null
}

export function SettingsView({
  canEdit,
  isSuperadmin,
  schools,
  userSchoolName,
}: SettingsViewProps) {
  const [selectedSchoolId, setSelectedSchoolId] = useState('')
  const [form, setForm] = useState<SystemSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setMsg(null)
    api
      .getSettings(isSuperadmin ? selectedSchoolId || undefined : undefined)
      .then((res) => {
        if (active) setForm(res)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [selectedSchoolId, isSuperadmin])

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    if (!form) return
    setSaving(true)
    setMsg(null)
    try {
      const updated = await api.updateSettings(
        form,
        isSuperadmin ? selectedSchoolId || undefined : undefined,
      )
      setForm(updated)
      setMsg({
        ok: true,
        text: selectedSchoolId
          ? 'Tanlangan maktab jadvali muvaffaqiyatli saqlandi.'
          : isSuperadmin
            ? 'Standart tizim jadvali muvaffaqiyatli saqlandi.'
            : 'Maktabingiz dars jadvali muvaffaqiyatli saqlandi.',
      })
    } catch (err) {
      setMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Xatolik yuz berdi',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSave} className="surface-card p-6 max-w-2xl space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Dars vaqtlari va bildirishnoma qoidalari
          </h2>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {isSuperadmin
              ? 'Har bir maktab uchun alohida yoki standart jadvalni sozlang'
              : `${userSchoolName || 'Maktabingiz'} uchun shaxsiy dars vaqtlari`}
          </p>
        </div>

        {isSuperadmin && (
          <div className="flex items-center gap-2 shrink-0">
            <SchoolIcon className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
            <select
              value={selectedSchoolId}
              onChange={(e) => setSelectedSchoolId(e.target.value)}
              className="input-field !w-56 !py-1.5 !text-xs"
            >
              <option value="">Umumiy standart</option>
              {schools.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {loading || !form ? (
        <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
          Yuklanmoqda...
        </div>
      ) : (
        <>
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
                onChange={(e) =>
                  setForm({ ...form, late_threshold_minutes: Number(e.target.value) })
                }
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
              <label
                key={item.key}
                className="flex items-center gap-2.5 text-xs cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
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

          {msg && (
            <div className={`text-xs ${msg.ok ? 'text-emerald-500' : 'text-rose-500'}`}>
              {msg.text}
            </div>
          )}

          {canEdit && (
            <div className="pt-2">
              <button type="submit" disabled={saving} className="btn-primary">
                <Save className="w-4 h-4" />
                {saving ? 'Saqlanmoqda...' : 'Saqlash'}
              </button>
            </div>
          )}
        </>
      )}
    </form>
  )
}
