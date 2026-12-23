import { useState, type FormEvent } from 'react'
import { ArrowLeft, KeyRound, Save, User as UserIcon } from 'lucide-react'
import { api } from '../lib/api'
import type { User } from '../types'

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
      </div>
    </div>
  )
}
