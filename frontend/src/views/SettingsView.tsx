import { useEffect, useState, type FormEvent } from 'react'
import { Activity, Clock, Database, Lock, Plus, Save, Trash2 } from 'lucide-react'
import { api } from '../lib/api'
import type { ClassSchedule, School, SystemHealth, SystemSettings } from '../types'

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
  const [schedules, setSchedules] = useState<ClassSchedule[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const [clsForm, setClsForm] = useState({
    class_name: '',
    shift_name: '2-smena',
    school_start_time: '12:00',
    school_end_time: '17:00',
    late_threshold_minutes: 15,
  })
  const [clsSaving, setClsSaving] = useState(false)

  useEffect(() => {
    if (isSuperadmin) {
      api.getHealth().then(setHealth).catch(() => {})
      setLoading(false)
      return
    }
    Promise.all([
      api.getSettings().catch(() => null),
      api.getClassSchedules().catch(() => []),
    ])
      .then(([s, list]) => {
        if (s) setForm(s)
        if (Array.isArray(list)) setSchedules(list)
      })
      .finally(() => setLoading(false))
  }, [isSuperadmin])

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    if (!form) return
    setSaving(true)
    setMsg(null)
    try {
      const updated = await api.updateSettings(form)
      setForm(updated)
      setMsg({ ok: true, text: 'Maktabingiz standart vaqtlari saqlandi.' })
    } catch (err) {
      setMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Xatolik yuz berdi',
      })
    } finally {
      setSaving(false)
    }
  }

  async function handleAddSchedule(e: FormEvent) {
    e.preventDefault()
    if (!clsForm.class_name.trim()) return
    setClsSaving(true)
    try {
      await api.upsertClassSchedule({
        ...clsForm,
        class_name: clsForm.class_name.trim(),
      })
      const list = await api.getClassSchedules()
      setSchedules(list)
      setClsForm((prev) => ({ ...prev, class_name: '' }))
    } finally {
      setClsSaving(false)
    }
  }

  async function handleDeleteSchedule(id: string) {
    await api.deleteClassSchedule(id)
    setSchedules((prev) => prev.filter((r) => r.id !== id))
  }

  // Developer / Superadmin view: strictly technical system health (NO school time editing)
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
              Maktab va sinf dars vaqtlari himoyalangan
            </h2>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Minimal ruxsat (Least Privilege) qoidasiga ko‘ra, dasturchilar maktablarning dars
              boshlanish/tugash vaqtlarini yoki bildirishnoma qoidalarini o‘zgartira olmaydi. Har
              bir maktab o‘zining umumiy va <b>sinf/smena bo‘yicha</b> (masalan: 1-smena 08:00,
              2-smena 12:00) vaqtlarini faqat o‘z kabinetida (<code>/school</code>) belgilaydi.
            </p>
          </div>
        </div>
      </div>
    )
  }

  // School Admin view: Default school schedule + per-class / shift overrides
  return (
    <div className="space-y-5 max-w-3xl">
      <form onSubmit={handleSave} className="surface-card p-6 space-y-5">
        <div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Umumiy maktab dars vaqtlari (standart)
          </h2>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {userSchoolName || 'Maktabingiz'} uchun alohida belgilanmagan sinflar shu vaqtdan foydalanadi
          </p>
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
              <button type="submit" disabled={saving} className="btn-primary">
                <Save className="w-4 h-4" />
                {saving ? 'Saqlanmoqda...' : 'Standart vaqtni saqlash'}
              </button>
            )}
          </>
        )}
      </form>

      {/* Per-Class / Shift Schedules */}
      <div className="surface-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-indigo-500" />
          <div>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Sinf / Smena bo‘yicha alohida vaqtlar
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Masalan: 1-smena (08:00), 2-smena (12:00 yoki 13:30)
            </p>
          </div>
        </div>

        {canEdit && (
          <form onSubmit={handleAddSchedule} className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
            <input
              className="input-field"
              placeholder="Sinf (7-A)"
              required
              value={clsForm.class_name}
              onChange={(e) => setClsForm({ ...clsForm, class_name: e.target.value })}
            />
            <select
              className="input-field"
              value={clsForm.shift_name}
              onChange={(e) => setClsForm({ ...clsForm, shift_name: e.target.value })}
            >
              <option value="1-smena">1-smena</option>
              <option value="2-smena">2-smena</option>
              <option value="3-smena">3-smena</option>
            </select>
            <input
              type="time"
              className="input-field"
              value={clsForm.school_start_time}
              onChange={(e) => setClsForm({ ...clsForm, school_start_time: e.target.value })}
            />
            <input
              type="time"
              className="input-field"
              value={clsForm.school_end_time}
              onChange={(e) => setClsForm({ ...clsForm, school_end_time: e.target.value })}
            />
            <input
              type="number"
              min={0}
              max={120}
              className="input-field"
              title="Kechikish chegarasi (daq.)"
              value={clsForm.late_threshold_minutes}
              onChange={(e) =>
                setClsForm({ ...clsForm, late_threshold_minutes: Number(e.target.value) })
              }
            />
            <button type="submit" disabled={clsSaving} className="btn-primary">
              <Plus className="w-4 h-4" />
              Qo‘shish
            </button>
          </form>
        )}

        <div className="overflow-x-auto border rounded-xl" style={{ borderColor: 'var(--border-subtle)' }}>
          <table className="w-full text-left text-xs">
            <thead style={{ background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}>
              <tr>
                <th className="px-4 py-2.5 font-medium">Sinf</th>
                <th className="px-4 py-2.5 font-medium">Smena</th>
                <th className="px-4 py-2.5 font-medium">Boshlanishi</th>
                <th className="px-4 py-2.5 font-medium">Tugashi</th>
                <th className="px-4 py-2.5 font-medium">Kechikish</th>
                {canEdit && <th className="px-4 py-2.5 font-medium text-right">Amal</th>}
              </tr>
            </thead>
            <tbody>
              {schedules.map((r) => (
                <tr key={r.id} className="border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <td className="px-4 py-2.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {r.class_name}
                  </td>
                  <td className="px-4 py-2.5" style={{ color: 'var(--text-secondary)' }}>
                    {r.shift_name}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-emerald-500">{r.school_start_time}</td>
                  <td className="px-4 py-2.5 font-mono text-sky-500">{r.school_end_time}</td>
                  <td className="px-4 py-2.5 font-mono" style={{ color: 'var(--text-secondary)' }}>
                    {r.late_threshold_minutes} daq.
                  </td>
                  {canEdit && (
                    <td className="px-4 py-2.5 text-right">
                      <button
                        onClick={() => handleDeleteSchedule(r.id)}
                        className="p-1.5 rounded-lg hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {schedules.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                    Alohida sinf/smena vaqtlari kiritilmagan (barcha sinflar standart vaqtda ishlaydi)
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
