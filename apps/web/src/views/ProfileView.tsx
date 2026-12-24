import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, KeyRound, Laptop, LogOut, Save, ShieldCheck, User as UserIcon } from 'lucide-react'
import { api } from '../lib/api'
import type { User, UserSessionItem } from '../types'

interface ProfileViewProps {
  user: User
  onUserUpdated: (user: User) => void
  onBack?: () => void
}

const ROLE_TEXT: Record<string, string> = {
  SUPERADMIN: 'Superadmin (Developer / Tizim boshqaruvchisi)',
  MINISTRY_VIEWER: 'Xalq Ta’limi Vazirligi (Faqat ko‘rish)',
  SCHOOL_ADMIN: 'Maktab ma’muri',
}

export function ProfileView({ user, onUserUpdated, onBack }: ProfileViewProps) {
  const [fullName, setFullName] = useState(user.full_name || '')
  const [email, setEmail] = useState(user.email || '')
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [savingPwd, setSavingPwd] = useState(false)
  const [pwdMsg, setPwdMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const [sessions, setSessions] = useState<UserSessionItem[]>([])
  const [tfaEnabled, setTfaEnabled] = useState(Boolean(user.two_factor_enabled))
  const [tfaSaving, setTfaSaving] = useState(false)

  useEffect(() => {
    api.getSessions().then(setSessions).catch(() => {})
  }, [])

  async function handleToggle2FA() {
    setTfaSaving(true)
    try {
      const res = await api.toggleTwoFactor(!tfaEnabled)
      setTfaEnabled(res.two_factor_enabled)
      onUserUpdated({ ...user, two_factor_enabled: res.two_factor_enabled })
    } finally {
      setTfaSaving(false)
    }
  }

  async function handleRevokeSession(id: string) {
    await api.revokeSession(id)
    setSessions((prev) => prev.filter((s) => s.id !== id))
  }

  async function handleRevokeAllOthers() {
    await api.revokeOtherSessions()
    setSessions((prev) => prev.filter((s) => s.is_current))
  }

  async function handleProfileSave(e: FormEvent) {
    e.preventDefault()
    setSavingProfile(true)
    setProfileMsg(null)
    try {
      const updated = await api.updateProfile({
        full_name: fullName.trim(),
        email: email.trim(),
      })
      onUserUpdated(updated)
      setProfileMsg({ ok: true, text: 'Profil ma’lumotlari muvaffaqiyatli saqlandi.' })
    } catch (err) {
      setProfileMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Profilni saqlashda xatolik',
      })
    } finally {
      setSavingProfile(false)
    }
  }

  async function handlePasswordSave(e: FormEvent) {
    e.preventDefault()
    setPwdMsg(null)
    if (newPassword.length < 6) {
      setPwdMsg({ ok: false, text: 'Yangi parol kamida 6 ta belgidan iborat bo‘lishi kerak.' })
      return
    }
    if (newPassword !== confirmPassword) {
      setPwdMsg({ ok: false, text: 'Yangi parollar bir-biriga mos kelmadi.' })
      return
    }
    setSavingPwd(true)
    try {
      await api.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPwdMsg({ ok: true, text: 'Parol muvaffaqiyatli yangilandi.' })
    } catch (err) {
      setPwdMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Parolni o‘zgartirishda xatolik',
      })
    } finally {
      setSavingPwd(false)
    }
  }

  const initials = (user.full_name || user.username || 'U')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <div
      className="fixed inset-0 z-40 overflow-y-auto p-6 sm:p-10 view-animate"
      style={{ background: 'var(--bg-app)' }}
    >
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          {onBack && (
            <button onClick={onBack} className="btn-secondary !w-fit">
              <ArrowLeft className="w-4 h-4" />
              Orqaga
            </button>
          )}
          <h1 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
            Profil sozlamalari
          </h1>
          <div className="w-20" />
        </div>
      {/* User Header Card */}
      <div className="surface-card p-6 flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-indigo-600/15 text-indigo-500 border border-indigo-500/25 flex items-center justify-center text-lg font-bold shrink-0">
          {initials}
        </div>
        <div className="min-w-0">
          <div className="text-base font-bold truncate" style={{ color: 'var(--text-primary)' }}>
            {user.full_name || user.username}
          </div>
          <div className="text-xs font-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
            @{user.username}
          </div>
          <div className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
            {ROLE_TEXT[user.role] || user.role}
            {user.school_name ? ` · ${user.school_name}` : ''}
          </div>
        </div>
      </div>

      {/* Profile Info Form */}
      <form onSubmit={handleProfileSave} className="surface-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <UserIcon className="w-4 h-4 text-indigo-500" />
          <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Shaxsiy ma’lumotlar
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
              To‘liq ism
            </label>
            <input
              type="text"
              className="input-field"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ism Familiya"
            />
          </div>
          <div>
            <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
              Elektron pochta
            </label>
            <input
              type="email"
              className="input-field"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@edugate.uz"
            />
          </div>
        </div>

        {profileMsg && (
          <div className={`text-xs ${profileMsg.ok ? 'text-emerald-500' : 'text-rose-500'}`}>
            {profileMsg.text}
          </div>
        )}

        <div>
          <button type="submit" disabled={savingProfile} className="btn-primary">
            <Save className="w-4 h-4" />
            {savingProfile ? 'Saqlanmoqda...' : 'Ma’lumotlarni saqlash'}
          </button>
        </div>
      </form>

      {/* Password Change Form */}
      <form onSubmit={handlePasswordSave} className="surface-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-amber-500" />
          <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Parolni o‘zgartirish
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
              Hozirgi parol
            </label>
            <input
              type="password"
              required
              className="input-field"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>
          <div>
            <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
              Yangi parol
            </label>
            <input
              type="password"
              required
              className="input-field"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
            />
          </div>
          <div>
            <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
              Parolni tasdiqlang
            </label>
            <input
              type="password"
              required
              className="input-field"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
            />
          </div>
        </div>

        {pwdMsg && (
          <div className={`text-xs ${pwdMsg.ok ? 'text-emerald-500' : 'text-rose-500'}`}>
            {pwdMsg.text}
          </div>
        )}

        <div>
          <button type="submit" disabled={savingPwd} className="btn-primary">
            <KeyRound className="w-4 h-4" />
            {savingPwd ? 'Yangilanmoqda...' : 'Parolni yangilash'}
          </button>
        </div>
      </form>

      {/* 2-Step Verification (Simple toggle) */}
      <div className="surface-card p-6 flex items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldCheck
            className={`w-5 h-5 mt-0.5 shrink-0 ${tfaEnabled ? 'text-emerald-500' : 'text-zinc-500'}`}
          />
          <div>
            <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              2-bosqichli tasdiqlash
            </div>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              Hisobga kirishda qo‘shimcha himoya qatlami ({tfaEnabled ? 'Yoqilgan' : 'O‘chirilgan'})
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={tfaSaving}
          onClick={handleToggle2FA}
          className={`relative w-12 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
            tfaEnabled ? 'bg-emerald-500' : 'bg-zinc-600/60'
          }`}
          aria-label="2-bosqichli tasdiqlash"
        >
          <span
            className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
              tfaEnabled ? 'left-6' : 'left-0.5'
            }`}
          />
        </button>
      </div>

      {/* Active Sessions */}
      <div className="surface-card overflow-hidden">
        <div
          className="px-6 py-4 border-b flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <Laptop className="w-4 h-4 text-indigo-500" />
            <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Faol sessiyalar ({sessions.length})
            </h2>
          </div>
          {sessions.length > 1 && (
            <button
              type="button"
              onClick={handleRevokeAllOthers}
              className="text-xs font-medium text-rose-500 hover:underline cursor-pointer"
            >
              Barcha boshqa qurilmalardan chiqish
            </button>
          )}
        </div>
        <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
          {sessions.map((s) => (
            <div key={s.id} className="px-6 py-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                    {s.user_agent.slice(0, 56)}
                  </span>
                  {s.is_current && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-500 border border-emerald-500/25 shrink-0">
                      Joriy
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  IP: {s.ip_address} · {s.created_at.replace('T', ' ').slice(0, 19)}
                </div>
              </div>
              {!s.is_current && (
                <button
                  type="button"
                  onClick={() => handleRevokeSession(s.id)}
                  className="p-1.5 rounded-lg hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer shrink-0"
                  style={{ color: 'var(--text-muted)' }}
                  title="Sessiyani bekor qilish"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
          {sessions.length === 0 && (
            <div className="px-6 py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Faol sessiyalar topilmadi (qayta kirganingizdan so‘ng ko‘rinadi)
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  )
}
