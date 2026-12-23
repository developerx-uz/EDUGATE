import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, Landmark, Lock, Moon, School, ShieldCheck, Sun, User as UserIcon } from 'lucide-react'
import { api } from '../lib/api'
import type { PortalMode, UserRole } from '../types'

interface LoginViewProps {
  portal: PortalMode
  onSuccess: () => void
  theme: 'dark' | 'light'
  onToggleTheme: () => void
}

const PORTAL_META: Record<
  PortalMode,
  {
    badge: string
    title: string
    subtitle: string
    placeholder: string
    accent: string
    allowedRole: UserRole
    wrongRoleMsg: string
    Icon: typeof ShieldCheck
    bullets: { label: string; value: string }[]
  }
> = {
  admin: {
    badge: 'EDUGATE /admin',
    title: 'Developer & Superadmin portali',
    subtitle: 'Tizimni to‘liq boshqarish, maktablar, kameralar va global sozlamalar.',
    placeholder: 'admin',
    accent: '#6366f1',
    allowedRole: 'SUPERADMIN',
    wrongRoleMsg: 'Ushbu sahifa faqat Superadmin / Developerlar uchun.',
    Icon: ShieldCheck,
    bullets: [
      { label: 'Maktablar', value: 'To‘liq' },
      { label: 'Kameralar', value: 'Token' },
      { label: 'Audit', value: 'Loglar' },
    ],
  },
  edu: {
    badge: 'EDUGATE /edu',
    title: 'Xalq Ta’limi Vazirligi monitoringi',
    subtitle: 'Respublika va hududlar kesimida faqat ko‘rish (Read-Only) tahliliy portali.',
    placeholder: 'xalq_talimi',
    accent: '#0ea5e9',
    allowedRole: 'MINISTRY_VIEWER',
    wrongRoleMsg: 'Ushbu sahifa faqat Xalq Ta’limi Vazirligi hisobi uchun.',
    Icon: Landmark,
    bullets: [
      { label: 'Rejim', value: 'Read-Only' },
      { label: 'Tahlil', value: 'Real-vaqt' },
      { label: 'Eksport', value: 'CSV' },
    ],
  },
  school: {
    badge: 'EDUGATE /school',
    title: 'Maktab kabineti',
    subtitle: 'Faqat o‘z maktabingiz o‘quvchilari, sinflari va o‘qituvchilarini boshqaring.',
    placeholder: 'maktab_logini',
    accent: '#10b981',
    allowedRole: 'SCHOOL_ADMIN',
    wrongRoleMsg: 'Ushbu sahifa faqat Maktab ma’muri hisobi uchun.',
    Icon: School,
    bullets: [
      { label: 'Kirish/Chiqish', value: '1+1 / kun' },
      { label: 'Sinf vaqtlari', value: 'Alohida' },
      { label: 'O‘qituvchi', value: 'Login' },
    ],
  },
  teacher: {
    badge: 'EDUGATE /teacher',
    title: 'Sinf rahbari kabineti',
    subtitle: 'Faqat o‘z sinfingiz o‘quvchilari va kunlik davomatini kuzating.',
    placeholder: 'sinf_rahbari_logini',
    accent: '#f59e0b',
    allowedRole: 'TEACHER',
    wrongRoleMsg: 'Ushbu sahifa faqat Sinf rahbari hisobi uchun.',
    Icon: UserIcon,
    bullets: [
      { label: 'Qamrov', value: 'O‘z sinfi' },
      { label: 'Davomat', value: '1+1 / kun' },
      { label: 'Kirish', value: 'Shaxsiy' },
    ],
  },
}

export function LoginView({ portal, onSuccess, theme, onToggleTheme }: LoginViewProps) {
  const meta = PORTAL_META[portal]
  const Icon = meta.Icon

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await api.login(username.trim(), password)
      const me = await api.getMe()
      if (me.role !== meta.allowedRole) {
        api.setToken('')
        setError(meta.wrongRoleMsg)
        return
      }
      onSuccess()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kirishda xatolik yuz berdi')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2" style={{ background: 'var(--bg-app)' }}>
      {/* Left Brand Panel */}
      <div
        className="hidden lg:flex flex-col justify-between p-12 border-r relative overflow-hidden"
        style={{
          background: 'var(--bg-sidebar)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div
          className="absolute -top-32 -left-32 w-96 h-96 rounded-full pointer-events-none"
          style={{
            background: `radial-gradient(circle, ${meta.accent}30 0%, transparent 70%)`,
          }}
        />
        <div className="relative flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-xl text-white flex items-center justify-center shadow-lg"
            style={{ background: meta.accent }}
          >
            <Icon className="w-5 h-5" />
          </div>
          <div>
            <div className="font-bold text-base tracking-tight" style={{ color: 'var(--text-primary)' }}>
              EDUGATE
            </div>
            <div className="text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
              {meta.badge}
            </div>
          </div>
        </div>

        <div className="relative max-w-md space-y-6">
          <h1
            className="text-3xl font-bold tracking-tight leading-tight"
            style={{ color: 'var(--text-primary)' }}
          >
            {meta.title}
          </h1>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {meta.subtitle}
          </p>

          <div className="grid grid-cols-3 gap-3 pt-2">
            {meta.bullets.map((item) => (
              <div key={item.label} className="surface-elevated p-3">
                <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {item.value}
                </div>
                <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {item.label}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative text-xs" style={{ color: 'var(--text-muted)' }}>
          © {new Date().getFullYear()} EDUGATE • Himoyalangan alohida kirish portali
        </div>
      </div>

      {/* Right Login Form */}
      <div className="flex flex-col justify-between p-6 sm:p-10">
        <div className="flex items-center justify-between">
          <div className="flex lg:hidden items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-xl text-white flex items-center justify-center"
              style={{ background: meta.accent }}
            >
              <Icon className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-sm leading-none">EDUGATE</div>
              <div className="text-[10px] font-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
                /{portal}
              </div>
            </div>
          </div>
          <div className="ml-auto">
            <button onClick={onToggleTheme} className="btn-secondary !px-2.5 !py-2" title="Mavzu">
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="w-full max-w-sm mx-auto">
          <div className="mb-7">
            <div
              className="inline-flex text-[11px] font-mono font-semibold px-2.5 py-1 rounded-full mb-3 border"
              style={{
                color: meta.accent,
                background: `${meta.accent}18`,
                borderColor: `${meta.accent}40`,
              }}
            >
              {meta.badge}
            </div>
            <h2 className="text-2xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Tizimga kirish
            </h2>
            <p className="text-sm mt-1.5" style={{ color: 'var(--text-secondary)' }}>
              {meta.title}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Foydalanuvchi nomi
              </label>
              <div className="relative">
                <UserIcon
                  className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={meta.placeholder}
                  className="input-field !pl-9"
                  autoComplete="username"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Parol
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="input-field !pl-9 !pr-9"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="text-xs px-3 py-2.5 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full !py-2.5 mt-1"
              style={{ background: meta.accent }}
            >
              {loading ? 'Tekshirilmoqda...' : 'Kirish'}
            </button>
          </form>
        </div>

        <div className="text-center text-xs" style={{ color: 'var(--text-muted)' }}>
          Alohida kirish manzili: <span className="font-mono">/{portal}</span>
        </div>
      </div>
    </div>
  )
}
