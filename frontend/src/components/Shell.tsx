import { useState, type ReactNode } from 'react'
import {
  Bell,
  Camera,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  School,
  Settings,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react'
import type { User } from '../types'

export type TabKey =
  | 'dashboard'
  | 'attendance'
  | 'schools'
  | 'students'
  | 'devices'
  | 'notifications'
  | 'settings'

interface ShellProps {
  user: User
  activeTab: TabKey
  onTabChange: (tab: TabKey) => void
  onLogout: () => void
  onRefresh: () => void
  refreshing: boolean
  theme: 'dark' | 'light'
  onToggleTheme: () => void
  children: ReactNode
}

const NAV_ITEMS: { key: TabKey; label: string; icon: typeof LayoutDashboard }[] = [
  { key: 'dashboard', label: 'Umumiy ko‘rinish', icon: LayoutDashboard },
  { key: 'attendance', label: 'Darvoza davomati', icon: ClipboardCheck },
  { key: 'schools', label: 'Maktablar', icon: School },
  { key: 'students', label: 'O‘quvchilar', icon: GraduationCap },
  { key: 'devices', label: 'Kameralar', icon: Camera },
  { key: 'notifications', label: 'Bildirishnomalar', icon: Bell },
  { key: 'settings', label: 'Sozlamalar', icon: Settings },
]

const ROLE_LABEL: Record<string, string> = {
  SUPERADMIN: 'Superadmin',
  MINISTRY_VIEWER: 'Vazirlik (Read-Only)',
  SCHOOL_ADMIN: 'Maktab ma’muri',
}

export function Shell({
  user,
  activeTab,
  onTabChange,
  onLogout,
  onRefresh,
  refreshing,
  theme,
  onToggleTheme,
  children,
}: ShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const currentTitle = NAV_ITEMS.find((n) => n.key === activeTab)?.label || 'EDUGATE'

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div
        className="h-14 px-4 flex items-center justify-between border-b shrink-0"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight truncate" style={{ color: 'var(--text-primary)' }}>
              EDUGATE
            </div>
            <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
              {ROLE_LABEL[user.role] || user.role}
            </div>
          </div>
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          className="md:hidden p-1.5 rounded-lg cursor-pointer"
          style={{ color: 'var(--text-muted)' }}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
          const active = activeTab === key
          return (
            <button
              key={key}
              onClick={() => {
                onTabChange(key)
                setMobileOpen(false)
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition cursor-pointer text-left"
              style={{
                background: active ? 'var(--accent-soft)' : 'transparent',
                color: active ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          )
        })}
      </nav>

      <div className="p-3 border-t shrink-0" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="surface-elevated p-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
              {user.full_name || user.username}
            </div>
            <div className="text-[10px] truncate font-mono" style={{ color: 'var(--text-muted)' }}>
              @{user.username}
            </div>
          </div>
          <button
            onClick={onLogout}
            className="p-1.5 rounded-lg hover:bg-rose-500/10 hover:text-rose-500 transition cursor-pointer shrink-0"
            style={{ color: 'var(--text-muted)' }}
            title="Chiqish"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="h-screen flex overflow-hidden" style={{ background: 'var(--bg-app)' }}>
      {/* Desktop Sidebar */}
      <aside
        className="hidden md:block w-60 border-r shrink-0"
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <aside
            className="relative w-64 max-w-[80vw] h-full border-r z-10"
            style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header
          className="h-14 px-4 sm:px-6 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="md:hidden btn-secondary !p-2"
              aria-label="Menyu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="text-sm sm:text-base font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
              {currentTitle}
            </h1>
            {user.role === 'MINISTRY_VIEWER' && (
              <span className="hidden sm:inline-flex text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-500/12 text-amber-500 border border-amber-500/25">
                Faqat ko‘rish
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button onClick={onRefresh} className="btn-secondary !px-2.5 !py-2" title="Yangilash">
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            <button onClick={onToggleTheme} className="btn-secondary !px-2.5 !py-2" title="Mavzu">
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-7xl mx-auto space-y-6">{children}</div>
        </main>
      </div>
    </div>
  )
}
