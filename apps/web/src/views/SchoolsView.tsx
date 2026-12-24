import { useMemo, useState, type FormEvent } from 'react'
import { KeyRound, Plus, Trash2, X } from 'lucide-react'
import { api } from '../lib/api'
import type { School } from '../types'

interface SchoolsViewProps {
  schools: School[]
  canEdit: boolean
  isSuperadmin: boolean
  onReload: () => void
  onSelectSchool?: (school: School) => void
}

type Tier = 'all' | 'green' | 'yellow' | 'red'
type Period = 'daily' | 'weekly' | 'monthly'

function getTier(rate: number): { key: 'green' | 'yellow' | 'red'; label: string; color: string; bg: string } {
  if (rate >= 90) {
    return { key: 'green', label: 'Yuqori', color: '#10b981', bg: 'rgba(16,185,129,0.12)' }
  }
  if (rate >= 75) {
    return { key: 'yellow', label: 'O‘rtacha', color: '#f59e0b', bg: 'rgba(245,158,11,0.12)' }
  }
  return { key: 'red', label: 'Past', color: '#f43f5e', bg: 'rgba(244,63,94,0.12)' }
}

export function SchoolsView({
  schools,
  canEdit,
  isSuperadmin,
  onReload,
  onSelectSchool,
}: SchoolsViewProps) {
  const [tierFilter, setTierFilter] = useState<Tier>('all')
  const [period, setPeriod] = useState<Period>('monthly')
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    name: '',
    code: '',
    address: '',
    phone: '',
    admin_username: '',
    admin_password: '',
  })

  // School login management modal (Developer / Superadmin only)
  const [acctSchool, setAcctSchool] = useState<School | null>(null)
  const [acctUsername, setAcctUsername] = useState('')
  const [acctPassword, setAcctPassword] = useState('')
  const [acctSaving, setAcctSaving] = useState(false)
  const [acctMsg, setAcctMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const ranked = useMemo(() => {
    const sorted = [...schools].sort((a, b) => (b.attendance_rate ?? 0) - (a.attendance_rate ?? 0))
    return sorted.map((sc, idx) => ({
      ...sc,
      rank: idx + 1,
      tier: getTier(sc.attendance_rate ?? 0),
    }))
  }, [schools])

  const counts = useMemo(() => {
    let green = 0
    let yellow = 0
    let red = 0
    for (const s of ranked) {
      if (s.tier.key === 'green') green += 1
      else if (s.tier.key === 'yellow') yellow += 1
      else red += 1
    }
    return { green, yellow, red }
  }, [ranked])

  const filtered = ranked.filter((s) => tierFilter === 'all' || s.tier.key === tierFilter)

  async function openAccountModal(sc: School) {
    setAcctSchool(sc)
    setAcctUsername('')
    setAcctPassword('')
    setAcctMsg(null)
    try {
      const info = await api.getSchoolAccount(sc.id)
      if (info.has_account && info.username) setAcctUsername(info.username)
    } catch {
      // keep empty
    }
  }

  async function handleSaveAccount(e: FormEvent) {
    e.preventDefault()
    if (!acctSchool) return
    setAcctSaving(true)
    setAcctMsg(null)
    try {
      await api.saveSchoolAccount(acctSchool.id, {
        username: acctUsername.trim(),
        password: acctPassword.trim() || undefined,
      })
      setAcctPassword('')
      setAcctMsg({ ok: true, text: 'Maktab logini muvaffaqiyatli saqlandi.' })
      onReload()
    } catch (err) {
      setAcctMsg({ ok: false, text: err instanceof Error ? err.message : 'Xatolik yuz berdi' })
    } finally {
      setAcctSaving(false)
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      await api.createSchool(form)
      setForm({ name: '', code: '', address: '', phone: '', admin_username: '', admin_password: '' })
      setOpen(false)
      onReload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xatolik yuz berdi')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string, name: string) {
    if (!confirm(`"${name}" maktabini o‘chirishni tasdiqlaysizmi?`)) return
    try {
      await api.deleteSchool(id)
      onReload()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'O‘chirib bo‘lmadi')
    }
  }

  return (
    <div className="space-y-5">
      {/* Rating Filter + Period Switch + Add School */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: 'all' as const, label: `Hammasi (${ranked.length})`, dot: '#6366f1' },
            { key: 'green' as const, label: `Yashil (${counts.green})`, dot: '#10b981' },
            { key: 'yellow' as const, label: `Sariq (${counts.yellow})`, dot: '#f59e0b' },
            { key: 'red' as const, label: `Qizil (${counts.red})`, dot: '#f43f5e' },
          ].map((f) => (
            <button
              key={f.key}
              onClick={() => setTierFilter(f.key)}
              className="px-3 py-1.5 rounded-xl text-xs font-medium border cursor-pointer transition inline-flex items-center gap-1.5"
              style={{
                background: tierFilter === f.key ? 'var(--accent-soft)' : 'var(--bg-surface)',
                borderColor: tierFilter === f.key ? 'var(--accent)' : 'var(--border-subtle)',
                color: tierFilter === f.key ? 'var(--text-primary)' : 'var(--text-secondary)',
              }}
            >
              <span className="w-2 h-2 rounded-full" style={{ background: f.dot }} />
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div
            className="inline-flex p-1 rounded-xl border"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            {[
              { key: 'daily' as const, label: 'Kunlik' },
              { key: 'weekly' as const, label: 'Haftalik' },
              { key: 'monthly' as const, label: 'Oylik' },
            ].map((p) => (
              <button
                key={p.key}
                onClick={() => setPeriod(p.key)}
                className="px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition"
                style={{
                  background: period === p.key ? 'var(--accent)' : 'transparent',
                  color: period === p.key ? '#fff' : 'var(--text-secondary)',
                }}
              >
                {p.label}
              </button>
            ))}
          </div>

          {canEdit && isSuperadmin && (
            <button onClick={() => setOpen(true)} className="btn-primary">
              <Plus className="w-4 h-4" />
              Maktab qo‘shish
            </button>
          )}
        </div>
      </div>

      {/* Schools Grid with Color Rating Bar */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 view-animate">
        {filtered.map((sc) => (
          <div
            key={sc.id}
            onClick={() => onSelectSchool?.(sc)}
            className={`surface-card surface-card-hover p-5 flex flex-col gap-4 relative overflow-hidden ${
              onSelectSchool ? 'cursor-pointer' : ''
            }`}
          >
            <div
              className="absolute left-0 top-0 bottom-0 w-1"
              style={{ background: sc.tier.color }}
            />
            <div className="flex items-start justify-between gap-2 pl-1">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md shrink-0"
                    style={{ background: sc.tier.bg, color: sc.tier.color }}
                  >
                    #{sc.rank}
                  </span>
                  <div className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                    {sc.name}
                  </div>
                </div>
                <div className="text-[11px] font-mono mt-1" style={{ color: 'var(--text-muted)' }}>
                  {sc.code}
                  {sc.admin_username ? ` · @${sc.admin_username}` : ''}
                </div>
              </div>
              {canEdit && isSuperadmin && (
                <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => openAccountModal(sc)}
                    className="p-1.5 rounded-lg hover:bg-indigo-500/10 hover:text-indigo-400 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                    title="Login berish / parolni yangilash"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(sc.id, sc.name)}
                    className="p-1.5 rounded-lg hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                    title="O‘chirish"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 pl-1">
              <div className="surface-elevated p-2.5 text-center">
                <div className="text-sm font-bold font-mono" style={{ color: 'var(--text-primary)' }}>
                  {sc.students_count ?? 0}
                </div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  O‘quvchi
                </div>
              </div>
              <div className="surface-elevated p-2.5 text-center">
                <div className="text-sm font-bold font-mono" style={{ color: 'var(--text-primary)' }}>
                  {sc.classes_count ?? 0}
                </div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Sinf
                </div>
              </div>
              <div className="surface-elevated p-2.5 text-center">
                <div className="text-sm font-bold font-mono" style={{ color: sc.tier.color }}>
                  {sc.attendance_rate ?? 0}%
                </div>
                <div className="text-[10px]" style={{ color: sc.tier.color }}>
                  {sc.tier.label}
                </div>
              </div>
            </div>

            <div
              className="text-[11px] flex items-center justify-between pt-2 pl-1 border-t"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              <span className="truncate">{sc.address || 'Manzil kiritilmagan'}</span>
              <span className="font-mono shrink-0 ml-2">
                {sc.online_devices_count ?? 0}/{sc.devices_count ?? 0} cam
              </span>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div
            className="surface-card p-10 text-center text-xs md:col-span-2 xl:col-span-3"
            style={{ color: 'var(--text-muted)' }}
          >
            Tanlangan toifa bo‘yicha maktablar topilmadi
          </div>
        )}
      </div>

      {/* Create School Modal */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="surface-card w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                Yangi maktab qo‘shish
              </h3>
              <button onClick={() => setOpen(false)} className="p-1 cursor-pointer" style={{ color: 'var(--text-muted)' }}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <input className="input-field" placeholder="Maktab nomi (masalan: 15-IDUM)" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <div className="grid grid-cols-2 gap-3">
                <input className="input-field" placeholder="Kod (SCH015)" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
                <input className="input-field" placeholder="Telefon" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <input className="input-field" placeholder="Manzil" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              <div className="grid grid-cols-2 gap-3 pt-1">
                <input className="input-field" placeholder="Maktab logini" required value={form.admin_username} onChange={(e) => setForm({ ...form, admin_username: e.target.value })} />
                <input className="input-field" type="password" placeholder="Parol" required value={form.admin_password} onChange={(e) => setForm({ ...form, admin_password: e.target.value })} />
              </div>
              {error && <div className="text-xs text-rose-400">{error}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setOpen(false)} className="btn-secondary">
                  Bekor qilish
                </button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? 'Saqlanmoqda...' : 'Saqlash'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* School Account (Login) Modal */}
      {acctSchool && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="surface-card w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Maktab logini (/school)
                </h3>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {acctSchool.name}
                </p>
              </div>
              <button onClick={() => setAcctSchool(null)} className="p-1 cursor-pointer" style={{ color: 'var(--text-muted)' }}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveAccount} className="space-y-3">
              <div>
                <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Foydalanuvchi nomi (Login)
                </label>
                <input className="input-field" required value={acctUsername} onChange={(e) => setAcctUsername(e.target.value)} placeholder="maktab_15" />
              </div>
              <div>
                <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Yangi parol (o‘zgartirish uchun kiriting)
                </label>
                <input className="input-field" type="password" value={acctPassword} onChange={(e) => setAcctPassword(e.target.value)} placeholder="Kamida 6 ta belgi" />
              </div>
              {acctMsg && <div className={`text-xs ${acctMsg.ok ? 'text-emerald-500' : 'text-rose-500'}`}>{acctMsg.text}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAcctSchool(null)} className="btn-secondary">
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
