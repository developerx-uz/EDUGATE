import { useState, type FormEvent } from 'react'
import { KeyRound, Plus, Search, Trash2, X } from 'lucide-react'
import { api } from '../lib/api'
import type { School, Teacher } from '../types'

interface TeachersViewProps {
  teachers: Teacher[]
  schools: School[]
  canEdit: boolean
  isSchoolAdmin: boolean
  onReload: () => void
}

export function TeachersView({
  teachers,
  schools,
  canEdit,
  isSchoolAdmin,
  onReload,
}: TeachersViewProps) {
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    school_id: schools[0]?.id || '',
    first_name: '',
    last_name: '',
    phone_number: '',
    subject: '',
    class_name: '',
  })

  // Teacher login / password modal (managed strictly by /school)
  const [acctTeacher, setAcctTeacher] = useState<Teacher | null>(null)
  const [acctUsername, setAcctUsername] = useState('')
  const [acctPassword, setAcctPassword] = useState('')
  const [acctActive, setAcctActive] = useState(true)
  const [acctSaving, setAcctSaving] = useState(false)
  const [acctMsg, setAcctMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const q = search.trim().toLowerCase()
  const filtered = teachers.filter((t) => {
    const full = `${t.first_name} ${t.last_name}`.toLowerCase()
    return (
      !q ||
      full.includes(q) ||
      (t.subject || '').toLowerCase().includes(q) ||
      (t.class_name || '').toLowerCase().includes(q)
    )
  })

  async function openAccountModal(t: Teacher) {
    setAcctTeacher(t)
    setAcctUsername('')
    setAcctPassword('')
    setAcctActive(true)
    setAcctMsg(null)
    try {
      const info = await api.getTeacherAccount(t.id)
      if (info.has_account && info.username) {
        setAcctUsername(info.username)
        setAcctActive(info.is_active !== false)
      }
    } catch {
      // ignore
    }
  }

  async function handleSaveAccount(e: FormEvent) {
    e.preventDefault()
    if (!acctTeacher) return
    setAcctSaving(true)
    setAcctMsg(null)
    try {
      await api.saveTeacherAccount(acctTeacher.id, {
        username: acctUsername.trim(),
        password: acctPassword.trim() || undefined,
        is_active: acctActive,
      })
      setAcctPassword('')
      setAcctMsg({ ok: true, text: 'O‘qituvchi logini muvaffaqiyatli saqlandi (/teacher).' })
    } catch (err) {
      setAcctMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Saqlashda xatolik',
      })
    } finally {
      setAcctSaving(false)
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      await api.createTeacher({
        ...form,
        school_id: isSchoolAdmin ? undefined : form.school_id || schools[0]?.id,
      })
      setForm({
        school_id: schools[0]?.id || '',
        first_name: '',
        last_name: '',
        phone_number: '',
        subject: '',
        class_name: '',
      })
      setOpen(false)
      onReload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xatolik yuz berdi')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(t: Teacher) {
    if (!confirm(`${t.first_name} ${t.last_name} ni o‘chirishni tasdiqlaysizmi?`)) return
    await api.deleteTeacher(t.id)
    onReload()
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search
            className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            className="input-field !pl-9"
            placeholder="Ism, fan yoki sinf bo‘yicha qidirish..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {canEdit ? (
          <button
            onClick={() => {
              setForm((f) => ({ ...f, school_id: f.school_id || schools[0]?.id || '' }))
              setOpen(true)
            }}
            className="btn-primary !w-fit"
          >
            <Plus className="w-4 h-4" />
            O‘qituvchi qo‘shish
          </button>
        ) : (
          <span className="inline-flex text-[11px] font-medium px-2.5 py-1 rounded-full bg-amber-500/12 text-amber-500 border border-amber-500/25 w-fit">
            Faqat ko‘rish · Tahrirlash faqat /school da
          </span>
        )}
      </div>

      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead style={{ background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}>
              <tr>
                <th className="px-5 py-3 font-medium">F.I.Sh.</th>
                <th className="px-5 py-3 font-medium">Fan</th>
                <th className="px-5 py-3 font-medium">Sinf rahbari</th>
                <th className="px-5 py-3 font-medium">Telefon</th>
                {!isSchoolAdmin && <th className="px-5 py-3 font-medium">Maktab</th>}
                {canEdit && <th className="px-5 py-3 font-medium text-right">Amal</th>}
              </tr>
            </thead>
            <tbody>
              {filtered.map((t) => (
                <tr
                  key={t.id}
                  className="border-t"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <td className="px-5 py-3 font-medium" style={{ color: 'var(--text-primary)' }}>
                    {t.full_name || `${t.first_name} ${t.last_name}`}
                  </td>
                  <td className="px-5 py-3" style={{ color: 'var(--text-secondary)' }}>
                    {t.subject || '—'}
                  </td>
                  <td className="px-5 py-3" style={{ color: 'var(--text-secondary)' }}>
                    {t.class_name || '—'}
                  </td>
                  <td className="px-5 py-3 font-mono" style={{ color: 'var(--text-secondary)' }}>
                    {t.phone_number || '—'}
                  </td>
                  {!isSchoolAdmin && (
                    <td className="px-5 py-3" style={{ color: 'var(--text-secondary)' }}>
                      {t.school_name || '—'}
                    </td>
                  )}
                  {canEdit && (
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {isSchoolAdmin && Boolean(t.class_name && t.class_name.trim()) && (
                          <button
                            onClick={() => openAccountModal(t)}
                            className="p-1.5 rounded-lg hover:bg-indigo-500/10 hover:text-indigo-400 cursor-pointer"
                            style={{ color: 'var(--text-muted)' }}
                            title="Sinf rahbari login/paroli (/teacher)"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => handleDelete(t)}
                          className="p-1.5 rounded-lg hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                          style={{ color: 'var(--text-muted)' }}
                          title="O‘chirish"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                    O‘qituvchilar qo‘shilmagan
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Teacher Modal */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="surface-card w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                Yangi o‘qituvchi qo‘shish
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
              <div className="grid grid-cols-2 gap-3">
                <input className="input-field" placeholder="Ism" required value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} />
                <input className="input-field" placeholder="Familiya" required value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input className="input-field" placeholder="Fan (Matematika)" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
                <input className="input-field" placeholder="Sinf (ixtiyoriy)" value={form.class_name} onChange={(e) => setForm({ ...form, class_name: e.target.value })} />
              </div>
              <input className="input-field" placeholder="Telefon (+998901234567)" value={form.phone_number} onChange={(e) => setForm({ ...form, phone_number: e.target.value })} />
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

      {/* Teacher Login / Password Modal */}
      {acctTeacher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="surface-card w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Sinf rahbari logini (/teacher)
                </h3>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {acctTeacher.full_name || `${acctTeacher.first_name} ${acctTeacher.last_name}`}
                </p>
              </div>
              <button onClick={() => setAcctTeacher(null)} className="p-1 cursor-pointer" style={{ color: 'var(--text-muted)' }}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveAccount} className="space-y-3">
              <div>
                <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Login
                </label>
                <input
                  className="input-field"
                  required
                  value={acctUsername}
                  onChange={(e) => setAcctUsername(e.target.value)}
                  placeholder="ali_ustoz"
                />
              </div>
              <div>
                <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Parol (yangilash uchun kiriting)
                </label>
                <input
                  type="password"
                  className="input-field"
                  value={acctPassword}
                  onChange={(e) => setAcctPassword(e.target.value)}
                  placeholder="Kamida 6 ta belgi"
                />
              </div>
              <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                <input
                  type="checkbox"
                  checked={acctActive}
                  onChange={(e) => setAcctActive(e.target.checked)}
                  className="rounded accent-indigo-600"
                />
                Hisob faol (bloklanmagan)
              </label>
              {acctMsg && (
                <div className={`text-xs ${acctMsg.ok ? 'text-emerald-500' : 'text-rose-500'}`}>
                  {acctMsg.text}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAcctTeacher(null)} className="btn-secondary">
                  Yopish
                </button>
                <button type="submit" disabled={acctSaving} className="btn-primary">
                  {acctSaving ? 'Saqlanmoqda...' : 'Saqlash'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
