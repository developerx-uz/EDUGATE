import { useEffect, useState, type FormEvent } from 'react'
import { Activity, CalendarDays, Clock, Database, Lock, Plus, Save, Trash2 } from 'lucide-react'
import { api } from '../lib/api'
import type { Holiday, School, SystemHealth, SystemSettings } from '../types'

interface SettingsViewProps {
  canEdit: boolean
  isSuperadmin: boolean
  schools: School[]
  userSchoolName?: string | null
}

export function SettingsView({
  canEdit,
  isSuperadmin,
  schools: _schools,
  userSchoolName,
}: SettingsViewProps) {
  const [form, setForm] = useState<SystemSettings | null>(null)
  const [health, setHealth] = useState<SystemHealth | null>(null)
  const [holidays, setHolidays] = useState<Holiday[]>([])
  const [hDate, setHDate] = useState('')
  const [hTitle, setHTitle] = useState('')
  const [hSaving, setHSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    api.getHolidays().then(setHolidays).catch(() => {})
    if (isSuperadmin) {
      api.getHealth().then(setHealth).catch(() => {})
      setLoading(false)
      return
    }
    api
      .getSettings()
      .then((s) => setForm(s))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [isSuperadmin])

  async function handleAddHoliday(e: FormEvent) {
    e.preventDefault()
    if (!hDate || !hTitle.trim()) return
    setHSaving(true)
    try {
      const created = await api.createHoliday({
        date_str: hDate,
        title: hTitle.trim(),
        holiday_type: isSuperadmin ? 'STATE_HOLIDAY' : 'BREAK',
      })
      setHolidays((prev) =>
        [...prev, created].sort((a, b) => a.date_str.localeCompare(b.date_str)),
      )
      setHDate('')
      setHTitle('')
    } finally {
      setHSaving(false)
    }
  }

  async function handleDeleteHoliday(id: string) {
    await api.deleteHoliday(id)
    setHolidays((prev) => prev.filter((h) => h.id !== id))
  }

  const holidayCard = (
    <div className="surface-card p-6 space-y-4">
      <div className="flex items-center gap-2">
        <CalendarDays className="w-4 h-4 text-sky-500" />
        <div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Dam olish kunlari, bayramlar va ta’tillar
          </h2>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Yakshanba avtomatik dam olish kuni. Qo‘shimcha bayram yoki ta’tilni shu yerdan qo‘shing.
          </p>
        </div>
      </div>

      <form onSubmit={handleAddHoliday} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
        <input
          type="date"
          required
          className="input-field"
          value={hDate}
          onChange={(e) => setHDate(e.target.value)}
        />
        <input
          className="input-field sm:col-span-2"
          required
          placeholder="Masalan: Navro‘z bayrami yoki Qishki ta’til"
          value={hTitle}
          onChange={(e) => setHTitle(e.target.value)}
        />
        <button type="submit" disabled={hSaving} className="btn-primary">
          <Plus className="w-4 h-4" />
          Qo‘shish
        </button>
      </form>

      <div className="divide-y border rounded-xl overflow-hidden" style={{ borderColor: 'var(--border-subtle)' }}>
        {holidays.map((h) => (
          <div key={h.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3 min-w-0">
              <span className="font-mono font-semibold text-sky-400 shrink-0">{h.date_str}</span>
              <span className="truncate" style={{ color: 'var(--text-primary)' }}>
                {h.title}
              </span>
            </div>
            {(isSuperadmin || h.school_id) && (
              <button
                type="button"
                onClick={() => handleDeleteHoliday(h.id)}
                className="p-1.5 rounded-lg hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer shrink-0"
                style={{ color: 'var(--text-muted)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ))}
        {holidays.length === 0 && (
          <div className="px-4 py-5 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            Qo‘shimcha bayram yoki ta’til kunlari kiritilmagan
          </div>
        )}
      </div>
    </div>
  )

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    if (!form) return
    setSaving(true)
    setMsg(null)
    try {
      const updated = await api.updateSettings({
        debounce_minutes: form.debounce_minutes,
        notify_entry: form.notify_entry,
        notify_late: form.notify_late,
        notify_exit: form.notify_exit,
      })
      setForm(updated)
      setMsg({ ok: true, text: 'Sozlamalar muvaffaqiyatli saqlandi.' })
    } catch (err) {
      setMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Xatolik yuz berdi',
      })
    } finally {
      setSaving(false)
    }
  }

  // Developer / Superadmin view: strictly technical system health
  if (isSuperadmin) {
    return (
      <div className="space-y-5 max-w-3xl">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="surface-card p-4 flex items-center gap-3">
            <Activity className="w-5 h-5 text-emerald-500 shrink-0" />
            <div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                API holati
              </div>
              <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                {health?.status === 'online' ? 'Onlayn' : health?.status || '—'}
              </div>
            </div>
          </div>
          <div className="surface-card p-4 flex items-center gap-3">
            <Database className="w-5 h-5 text-indigo-500 shrink-0" />
            <div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Ma’lumotlar bazasi
              </div>
              <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                {health?.database?.connected ? 'Ulangan' : 'Uzilgan'}
              </div>
            </div>
          </div>
          <div className="surface-card p-4">
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Tizim versiyasi
            </div>
            <div
              className="text-sm font-bold font-mono mt-0.5"
              style={{ color: 'var(--text-primary)' }}
            >
              v{health?.version || '1.1.0'}
            </div>
          </div>
        </div>

        <div className="surface-card p-6 flex items-start gap-3">
          <Lock className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Dars vaqtlari himoyalangan
            </h2>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Minimal ruxsat (Least Privilege) qoidasiga ko‘ra, dasturchilar maktab va sinf
              dars vaqtlarini o‘zgartira olmaydi. Har bir sinfning kirish/chiqish vaqti faqat
              maktab kabinetida (<code>/school</code> → <b>Maktab Sinflari</b> →{' '}
              <b>Sinf Sozlamalari</b>) belgilanadi.
            </p>
          </div>
        </div>

        {holidayCard}
      </div>
    )
  }

  // School Admin view: notification & debounce settings ONLY (class times live inside each class!)
  return (
    <div className="space-y-5 max-w-2xl">
      <div className="surface-card p-5 flex items-start gap-3">
        <Clock className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Umumiy maktab dars vaqti ishlatilmaydi. Har bir sinfning kirish, chiqish va
          kechikish vaqtini <b style={{ color: 'var(--text-primary)' }}>Maktab Sinflari</b>{' '}
          bo‘limidan sinf ichiga kirib,{' '}
          <b style={{ color: 'var(--text-primary)' }}>Sinf Sozlamalari</b> orqali belgilang.
        </p>
      </div>

      <form onSubmit={handleSave} className="surface-card p-6 space-y-5">
        <div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Bildirishnoma va signal filtri
          </h2>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {userSchoolName || 'Maktabingiz'} uchun Telegram xabarnoma qoidalari
          </p>
        </div>

        {loading || !form ? (
          <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            Yuklanmoqda...
          </div>
        ) : (
          <>
            <div className="max-w-xs">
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
              <button type="submit" disabled={saving} className="btn-primary">
                <Save className="w-4 h-4" />
                {saving ? 'Saqlanmoqda...' : 'Saqlash'}
              </button>
            )}
          </>
        )}
      </form>

      {holidayCard}
    </div>
  )
}
