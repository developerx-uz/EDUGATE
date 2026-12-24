import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Check, Copy, KeyRound, Pencil, Plus, Search, Users, X } from 'lucide-react'
import { api } from '../lib/api'

type AdminUserRow = Awaited<ReturnType<typeof api.getAdminUsers>>[number]

const ROLE_META: Record<string, { label: string; color: string }> = {
  SUPERADMIN: { label: 'Superadmin', color: 'bg-indigo-500/15 text-indigo-400' },
  MINISTRY_VIEWER: { label: 'Vazirlik (Monitoring)', color: 'bg-sky-500/15 text-sky-400' },
  SCHOOL_ADMIN: { label: 'Maktab ma’muri', color: 'bg-emerald-500/15 text-emerald-400' },
  TEACHER: { label: 'Sinf rahbari', color: 'bg-amber-500/15 text-amber-400' },
}

export function AdminsView() {
  const [users, setUsers] = useState<AdminUserRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('ALL')

  const [showCreate, setShowCreate] = useState(false)
  const [saving, setSaving] = useState(false)
  const [createForm, setCreateForm] = useState({
    username: '',
    full_name: '',
    email: '',
    role: 'MINISTRY_VIEWER',
  })

  const [editing, setEditing] = useState<AdminUserRow | null>(null)
  const [editForm, setEditForm] = useState({
    full_name: '',
    role: 'MINISTRY_VIEWER',
    is_active: true,
  })

  const [generatedCreds, setGeneratedCreds] = useState<{ username: string; password: string } | null>(null)
  const [copied, setCopied] = useState(false)

  async function loadUsers() {
    setLoading(true)
    setError('')
    try {
      const data = await api.getAdminUsers()
      setUsers(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Boshqaruvchilarni yuklashda xatolik')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadUsers()
  }, [])

  async function handleCreate(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const res = await api.createAdminUser({
        username: createForm.username.trim(),
        full_name: createForm.full_name.trim(),
        email: createForm.email.trim() || undefined,
        role: createForm.role,
      })
      setGeneratedCreds({ username: res.username, password: res.generated_password })
      setCopied(false)
      setCreateForm({ username: '', full_name: '', email: '', role: 'MINISTRY_VIEWER' })
      setShowCreate(false)
      await loadUsers()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Yaratishda xatolik')
    } finally {
      setSaving(false)
    }
  }

  async function handleEditSave(e: FormEvent) {
    e.preventDefault()
    if (!editing) return
    setSaving(true)
    setError('')
    try {
      await api.updateAdminUser(editing.id, {
        full_name: editForm.full_name.trim(),
        role: editForm.role,
        is_active: editForm.is_active,
      })
      setEditing(null)
      await loadUsers()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Saqlashda xatolik')
    } finally {
      setSaving(false)
    }
  }

  async function handleResetPassword(u: AdminUserRow) {
    if (!window.confirm(`@${u.username} uchun server tomonidan yangi avtomatik parol yaratilsinmi? Eski sessiyalar yopiladi.`)) {
      return
    }
    setError('')
    try {
      const res = await api.resetAdminUserPassword(u.id)
      setGeneratedCreds({ username: res.username, password: res.generated_password })
      setCopied(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Parolni yangilashda xatolik')
    }
  }

  async function copyPassword() {
    if (!generatedCreds) return
    try {
      await navigator.clipboard.writeText(
        `Login: ${generatedCreds.username}\nParol: ${generatedCreds.password}`,
      )
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* ignore */
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return users.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false
      if (!q) return true
      return (
        u.username.toLowerCase().includes(q) ||
        (u.full_name || '').toLowerCase().includes(q) ||
        (u.school_name || '').toLowerCase().includes(q)
      )
    })
  }, [users, search, roleFilter])

  return (
    <div className="space-y-4 view-animate">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Login, ism yoki maktab bo‘yicha qidirish..."
              className="input-field !pl-9"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { key: 'ALL', label: `Barchasi (${users.length})` },
              { key: 'SUPERADMIN', label: 'Superadmin' },
              { key: 'MINISTRY_VIEWER', label: 'Vazirlik' },
              { key: 'SCHOOL_ADMIN', label: 'Maktab' },
              { key: 'TEACHER', label: 'Sinf rahbari' },
            ].map((item) => (
              <button
                key={item.key}
                onClick={() => setRoleFilter(item.key)}
                className={
                  roleFilter === item.key
                    ? 'btn-primary !w-fit !py-1.5 !px-3 text-xs'
                    : 'btn-secondary !w-fit !py-1.5 !px-3 text-xs'
                }
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={() => {
            setShowCreate((v) => !v)
            setEditing(null)
          }}
          className="btn-primary !w-fit shrink-0"
        >
          {showCreate ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showCreate ? 'Yopish' : 'Yangi boshqaruvchi'}
        </button>
      </div>

      {generatedCreds && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs space-y-0.5">
            <p className="font-semibold text-emerald-400">
              Server tomonidan yaratilgan kirish ma’lumotlari (faqat bir marta ko‘rsatiladi)
            </p>
            <p className="font-mono" style={{ color: 'var(--text-primary)' }}>
              Login: <strong>@{generatedCreds.username}</strong> · Parol: <strong>{generatedCreds.password}</strong>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => void copyPassword()} className="btn-secondary !w-fit !py-1.5 !px-3 text-xs">
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Nusxalandi' : 'Nusxalash'}
            </button>
            <button onClick={() => setGeneratedCreds(null)} className="btn-secondary !w-fit !p-1.5">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {showCreate && (
        <form onSubmit={handleCreate} className="surface-card p-5 space-y-4">
          <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Yangi boshqaruvchi yaratish (parol server tomonidan avtomatik beriladi)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                F.I.SH *
              </label>
              <input
                required
                value={createForm.full_name}
                onChange={(e) => setCreateForm((f) => ({ ...f, full_name: e.target.value }))}
                placeholder="Aliyev Vali"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Login *
              </label>
              <input
                required
                value={createForm.username}
                onChange={(e) => setCreateForm((f) => ({ ...f, username: e.target.value }))}
                placeholder="admin_support"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Roli
              </label>
              <select
                value={createForm.role}
                onChange={(e) => setCreateForm((f) => ({ ...f, role: e.target.value }))}
                className="input-field"
              >
                <option value="MINISTRY_VIEWER">Vazirlik (Monitoring)</option>
                <option value="SUPERADMIN">Superadmin</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Email (ixtiyoriy)
              </label>
              <input
                type="email"
                value={createForm.email}
                onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="user@edugate.uz"
                className="input-field"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary !w-fit">
              Bekor qilish
            </button>
            <button type="submit" disabled={saving} className="btn-primary !w-fit">
              {saving ? 'Yaratilmoqda...' : 'Yaratish'}
            </button>
          </div>
        </form>
      )}

      {editing && (
        <form onSubmit={handleEditSave} className="surface-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Tahrirlash: @{editing.username}
            </h3>
            <button type="button" onClick={() => setEditing(null)} className="btn-secondary !w-fit !p-1.5">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                F.I.SH
              </label>
              <input
                required
                value={editForm.full_name}
                onChange={(e) => setEditForm((f) => ({ ...f, full_name: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Roli
              </label>
              <select
                value={editForm.role}
                onChange={(e) => setEditForm((f) => ({ ...f, role: e.target.value }))}
                className="input-field"
              >
                <option value="SUPERADMIN">Superadmin</option>
                <option value="MINISTRY_VIEWER">Vazirlik (Monitoring)</option>
                <option value="SCHOOL_ADMIN">Maktab ma’muri</option>
                <option value="TEACHER">Sinf rahbari</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Holat
              </label>
              <select
                value={editForm.is_active ? 'active' : 'inactive'}
                onChange={(e) => setEditForm((f) => ({ ...f, is_active: e.target.value === 'active' }))}
                className="input-field"
              >
                <option value="active">Faol</option>
                <option value="inactive">Nofaol</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="btn-secondary !w-fit">
              Bekor qilish
            </button>
            <button type="submit" disabled={saving} className="btn-primary !w-fit">
              {saving ? 'Saqlanmoqda...' : 'Saqlash'}
            </button>
          </div>
        </form>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-400">
          {error}
        </div>
      )}

      <div className="surface-card overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            Yuklanmoqda...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Users className="w-7 h-7 mx-auto opacity-40" />
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Mos boshqaruvchi topilmadi
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                  <th className="px-4 py-3">F.I.SH</th>
                  <th className="px-4 py-3">Login</th>
                  <th className="px-4 py-3">Roli</th>
                  <th className="px-4 py-3">Maktab</th>
                  <th className="px-4 py-3">Holat</th>
                  <th className="px-4 py-3 text-right">Amallar</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((u) => {
                  const meta = ROLE_META[u.role] || { label: u.role, color: 'bg-slate-500/15 text-slate-300' }
                  return (
                    <tr key={u.id} className="border-b last:border-b-0" style={{ borderColor: 'var(--border-subtle)' }}>
                      <td className="px-4 py-3 font-medium" style={{ color: 'var(--text-primary)' }}>
                        {u.full_name}
                      </td>
                      <td className="px-4 py-3 font-mono" style={{ color: 'var(--text-muted)' }}>
                        @{u.username}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${meta.color}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3" style={{ color: 'var(--text-muted)' }}>
                        {u.school_name || 'Markaziy (barchasi)'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            u.is_active
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-rose-500/15 text-rose-400'
                          }`}
                        >
                          {u.is_active ? 'Faol' : 'Nofaol'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => {
                              setEditing(u)
                              setShowCreate(false)
                              setEditForm({
                                full_name: u.full_name,
                                role: u.role,
                                is_active: u.is_active,
                              })
                            }}
                            className="btn-secondary !w-fit !p-1.5"
                            title="Tahrirlash"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => void handleResetPassword(u)}
                            className="btn-secondary !w-fit !py-1.5 !px-2 text-[11px]"
                            title="Serverda avtomatik yangi parol berish"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            Parol
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
