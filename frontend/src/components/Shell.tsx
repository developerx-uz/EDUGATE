import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Bell,
  Camera,
  ChevronDown,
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
  Users,
  X,
} from 'lucide-react'
import type { PortalMode, User } from '../types'

export type TabKey =
  | 'dashboard'
  | 'attendance'
  | 'schools'
  | 'classes'
  | 'students'
  | 'teachers'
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
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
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

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  const navItems: { key: TabKey; label: string; icon: typeof LayoutDashboard }[] =
    portal === 'edu'
      ? [
          { key: 'dashboard', label: 'Umumiy ko‘rinish', icon: LayoutDashboard },
          { key: 'schools', label: 'Maktablar', icon: School },
          { key: 'notifications', label: 'Bildirishnomalar', icon: Bell },
        ]
      : portal === 'school'
        ? [
            { key: 'dashboard', label: 'Maktabim statistikasi', icon: LayoutDashboard },
            { key: 'classes', label: 'Sinflar', icon: School },
            { key: 'students', label: 'O‘quvchilar', icon: GraduationCap },
            { key: 'teachers', label: 'O‘qituvchilar', icon: Users },
            { key: 'attendance', label: 'Darvoza davomati', icon: ClipboardCheck },
            { key: 'settings', label: 'Maktab vaqtlari', icon: Settings },
          ]
        : [
            { key: 'dashboard', label: 'Umumiy ko‘rinish', icon: LayoutDashboard },
            { key: 'schools', label: 'Maktablar & Login', icon: School },
            { key: 'devices', label: 'Kameralar & Token', icon: Camera },
            { key: 'notifications', label: 'Audit & Xabarlar', icon: Bell },
            { key: 'settings', label: 'Tizim & Sozlamalar', icon: Settings },
          ]

  const currentTitle =
    activeTab === 'profile'
      ? 'Profil sozlamalari'
      : navItems.find((n) => n.key === activeTab)?.label || 'EDUGATE'

  const initials = (user.full_name || user.username || 'U')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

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
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="md:hidden btn-secondary !p-2"
              aria-label="Menyu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              onClick={toggleCollapsed}
              className="hidden md:inline-flex btn-secondary !p-2"
              title={collapsed ? 'Panelni ochish' : 'Panelni yopish'}
              aria-label={collapsed ? 'Panelni ochish' : 'Panelni yopish'}
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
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

            {/* Top-right Profile Dropdown */}
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setProfileMenuOpen((v) => !v)}
                className="flex items-center gap-2 px-2 py-1.5 rounded-xl border transition cursor-pointer"
                style={{
                  background: 'var(--bg-elevated)',
                  borderColor: profileMenuOpen ? 'var(--accent)' : 'var(--border-subtle)',
                }}
              >
                <div className="w-7 h-7 rounded-lg bg-indigo-600/15 text-indigo-400 border border-indigo-500/25 flex items-center justify-center text-[11px] font-bold shrink-0">
                  {initials}
                </div>
                <span
                  className="hidden sm:inline text-xs font-medium max-w-[140px] truncate"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {user.full_name || user.username}
                </span>
                <ChevronDown className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
              </button>

              {profileMenuOpen && (
                <div
                  className="absolute right-0 mt-2 w-56 rounded-xl border shadow-2xl p-1.5 z-50"
                  style={{
                    background: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  <div
                    className="px-3 py-2 border-b mb-1"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div
                      className="text-xs font-semibold truncate"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {user.full_name || user.username}
                    </div>
                    <div
                      className="text-[10px] font-mono truncate"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      @{user.username}
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      onTabChange('profile')
                      setProfileMenuOpen(false)
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition cursor-pointer hover:bg-indigo-500/10"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <UserIcon className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
                    Profil sozlamalari
                  </button>

                  <button
                    onClick={() => {
                      onToggleTheme()
                    }}
                    className="w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition cursor-pointer hover:bg-indigo-500/10"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <span className="flex items-center gap-2.5">
                      {theme === 'dark' ? (
                        <Sun className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
                      ) : (
                        <Moon className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
                      )}
                      Mavzu
                    </span>
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {theme === 'dark' ? 'Qorong‘u' : 'Yorug‘'}
                    </span>
                  </button>

                  <div
                    className="my-1 border-t"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />

                  <button
                    onClick={() => {
                      setProfileMenuOpen(false)
                      onLogout()
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-rose-500 transition cursor-pointer hover:bg-rose-500/10"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Chiqish
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-7xl mx-auto space-y-6">{children}</div>
        </main>
      </div>
    </div>
  )
}
