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
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  School,
  Settings,
  ShieldCheck,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react'
import type { PortalMode, User } from '../types'

export type TabKey =
  | 'dashboard'
  | 'attendance'
  | 'schools'
  | 'students'
  | 'devices'
  | 'notifications'
  | 'settings'
  | 'profile'

interface ShellProps {
  user: User
  portal: PortalMode
  activeTab: TabKey
  onTabChange: (tab: TabKey) => void
  onLogout: () => void
  onRefresh: () => void
  refreshing: boolean
  theme: 'dark' | 'light'
  onToggleTheme: () => void
  children: ReactNode
}

const ROLE_LABEL: Record<string, string> = {
  SUPERADMIN: 'Superadmin · /admin',
  MINISTRY_VIEWER: 'Vazirlik · /edu',
  SCHOOL_ADMIN: 'Maktab · /school',
}

export function Shell({
  user,
  portal,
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
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('edugate_sidebar_collapsed') === 'true'
  })

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev
      localStorage.setItem('edugate_sidebar_collapsed', String(next))
      return next
    })
  }

  const navItems: { key: TabKey; label: string; icon: typeof LayoutDashboard }[] = [
    { key: 'dashboard', label: 'Umumiy ko‘rinish', icon: LayoutDashboard },
    { key: 'attendance', label: 'Darvoza davomati', icon: ClipboardCheck },
    ...(portal !== 'school'
      ? [{ key: 'schools' as const, label: 'Maktablar', icon: School }]
      : []),
    { key: 'students', label: 'O‘quvchilar', icon: GraduationCap },
    { key: 'devices', label: 'Kameralar', icon: Camera },
    { key: 'notifications', label: 'Bildirishnomalar', icon: Bell },
    { key: 'settings', label: portal === 'school' ? 'Maktab vaqtlari' : 'Sozlamalar', icon: Settings },
    { key: 'profile', label: 'Profil', icon: UserIcon },
  ]

  const currentTitle = navItems.find((n) => n.key === activeTab)?.label || 'EDUGATE'

  const renderSidebar = (isMobile = false) => {
    const isNarrow = !isMobile && collapsed
    return (
      <div className="flex flex-col h-full">
        <div
          className={`h-14 flex items-center border-b shrink-0 ${
            isNarrow ? 'justify-center px-2' : 'justify-between px-4'
          }`}
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            {!isNarrow && (
              <div className="min-w-0">
                <div
                  className="text-sm font-bold tracking-tight truncate"
                  style={{ color: 'var(--text-primary)' }}
                >
                  EDUGATE
                </div>
                <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                  {ROLE_LABEL[user.role] || user.role}
                </div>
              </div>
            )}
          </div>
          {isMobile && (
            <button
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-lg cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto">
          {navItems.map(({ key, label, icon: Icon }) => {
            const active = activeTab === key
            return (
              <button
                key={key}
                onClick={() => {
                  onTabChange(key)
                  setMobileOpen(false)
                }}
                title={isNarrow ? label : undefined}
                className={`w-full flex items-center rounded-lg text-[13px] font-medium transition cursor-pointer ${
                  isNarrow ? 'justify-center p-2.5' : 'gap-2.5 px-3 py-2 text-left'
                }`}
                style={{
                  background: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!isNarrow && <span className="truncate">{label}</span>}
              </button>
            )
          })}
        </nav>

        <div className="p-2.5 border-t shrink-0 space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
          {!isMobile && (
            <button
              onClick={toggleCollapsed}
              title={isNarrow ? 'Panelni ochish' : 'Panelni yopish'}
              className={`w-full flex items-center rounded-lg text-xs font-medium py-2 transition cursor-pointer hover:bg-white/5 ${
                isNarrow ? 'justify-center px-2' : 'gap-2 px-3'
              }`}
              style={{ color: 'var(--text-muted)' }}
            >
              {isNarrow ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <>
                  <PanelLeftClose className="w-4 h-4" />
                  <span>Panelni yopish</span>
                </>
              )}
            </button>
          )}

          <div
            className={`surface-elevated p-2 flex items-center ${
              isNarrow ? 'justify-center' : 'justify-between gap-2'
            }`}
          >
            {!isNarrow && (
              <button
                onClick={() => {
                  onTabChange('profile')
                  setMobileOpen(false)
                }}
                className="min-w-0 text-left cursor-pointer flex-1"
              >
                <div
                  className="text-xs font-semibold truncate"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {user.full_name || user.username}
                </div>
                <div className="text-[10px] truncate font-mono" style={{ color: 'var(--text-muted)' }}>
                  @{user.username}
                </div>
              </button>
            )}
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
  }

  return (
    <div className="h-screen flex overflow-hidden" style={{ background: 'var(--bg-app)' }}>
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden md:block border-r shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[68px]' : 'w-60'
        }`}
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
      >
        {renderSidebar(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            className="relative w-64 max-w-[80vw] h-full border-r z-10"
            style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
          >
            {renderSidebar(true)}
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
            <h1
              className="text-sm sm:text-base font-semibold truncate"
              style={{ color: 'var(--text-primary)' }}
            >
              {currentTitle}
            </h1>
            {user.role === 'MINISTRY_VIEWER' && (
              <span className="hidden sm:inline-flex text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-500/12 text-amber-500 border border-amber-500/25">
                Faqat ko‘rish
              </span>
            )}
            {user.role === 'SCHOOL_ADMIN' && user.school_name && (
              <span className="hidden sm:inline-flex text-[10px] font-medium px-2 py-0.5 rounded-full bg-indigo-500/12 text-indigo-400 border border-indigo-500/25">
                {user.school_name}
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
            <button
              onClick={() => onTabChange('profile')}
              className="btn-secondary !px-2.5 !py-2"
              title="Profil sozlamalari"
            >
              <UserIcon className="w-4 h-4" />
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
