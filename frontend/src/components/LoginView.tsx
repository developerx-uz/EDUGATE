import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, Lock, Moon, ShieldCheck, Sun, User as UserIcon } from 'lucide-react'
import { api } from '../lib/api'

interface LoginViewProps {
  onSuccess: () => void
  theme: 'dark' | 'light'
  onToggleTheme: () => void
}

export function LoginView({ onSuccess, theme, onToggleTheme }: LoginViewProps) {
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
            background: 'radial-gradient(circle, rgba(99,102,241,0.18) 0%, transparent 70%)',
          }}
        />
        <div className="relative flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-500/25">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="font-bold text-base tracking-tight" style={{ color: 'var(--text-primary)' }}>
              EDUGATE
            </div>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Xalq Ta&apos;limi Vazirligi Platformasi
            </div>
          </div>
        </div>

        <div className="relative max-w-md space-y-6">
          <h1 className="text-3xl font-bold tracking-tight leading-tight" style={{ color: 'var(--text-primary)' }}>
            Maktab davomati va darvoza xavfsizligi uchun yagona boshqaruv markazi
          </h1>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Har bir o&apos;quvchining kirish va chiqish vaqtini real kamera yoki Face ID terminali orqali
            avtomatik qayd eting. Vazirlik, tuman va maktab kesimida aniq hisobotlar.
          </p>

          <div className="grid grid-cols-3 gap-3 pt-2">
            {[
              { label: 'Kirish/Chiqish', value: '1+1 / kun' },
              { label: 'Offline bufer', value: 'SQLite' },
              { label: 'Xavfsizlik', value: 'RBAC' },
            ].map((item) => (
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
          © {new Date().getFullYear()} EDUGATE • Himoyalangan ichki boshqaruv tizimi
        </div>
      </div>

      {/* Right Login Form */}
      <div className="flex flex-col justify-between p-6 sm:p-10">
        <div className="flex items-center justify-between">
          <div className="flex lg:hidden items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <span className="font-bold text-sm">EDUGATE</span>
          </div>
          <div className="ml-auto">
            <button onClick={onToggleTheme} className="btn-secondary !px-2.5 !py-2" title="Mavzuni almashtirish">
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="w-full max-w-sm mx-auto">
          <div className="mb-7">
            <h2 className="text-2xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Tizimga kirish
            </h2>
            <p className="text-sm mt-1.5" style={{ color: 'var(--text-secondary)' }}>
              Superadmin, Vazirlik yoki Maktab hisobingiz bilan kiring.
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
                  placeholder="admin yoki xalq_talimi"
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

            <button type="submit" disabled={loading} className="btn-primary w-full !py-2.5 mt-1">
              {loading ? 'Tekshirilmoqda...' : 'Kirish'}
            </button>
          </form>
        </div>

        <div className="text-center text-xs" style={{ color: 'var(--text-muted)' }}>
          FastAPI + React + OpenCV YuNet/SFace
        </div>
      </div>
    </div>
  )
}
