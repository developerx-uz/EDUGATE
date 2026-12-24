import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  BarChart3,
  Bell,
  Camera,
  ChevronDown,
  ClipboardCheck,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  School,
  Settings,
  ShieldCheck,
  Sun,
  User as UserIcon,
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
  | 'admins'
  | 'stats'
  | 'chat'
  | 'live_camera'
  | 'notifications'
  | 'support'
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
  notifCount?: number
  children: ReactNode
}

const ROLE_LABEL: Record<string, string> = {
  SUPERADMIN: 'Superadmin',
  MINISTRY_VIEWER: 'Vazirlik',
  SCHOOL_ADMIN: 'Maktab',
  TEACHER: 'Sinf rahbari',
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
  notifCount = 0,
  children,
}: ShellProps) {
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
          { key: 'stats', label: 'Statistika', icon: BarChart3 },
          { key: 'chat', label: 'Chatlar', icon: MessageSquare },
          { key: 'notifications', label: 'Bildirishnomalar', icon: Bell },
          { key: 'support', label: 'Support murojaat', icon: LifeBuoy },
        ]
      : portal === 'school'
        ? [
            { key: 'dashboard', label: "Umumiy Ko'rinish", icon: LayoutDashboard },
            { key: 'attendance', label: 'Davomat Statistikasi', icon: ClipboardCheck },
            { key: 'classes', label: 'Maktab Sinflari', icon: School },
            { key: 'teachers', label: 'O‘qituvchilar', icon: UserIcon },
            { key: 'live_camera', label: 'Jonli Kamera', icon: Camera },
            { key: 'chat', label: 'Chatlar', icon: MessageSquare },
            { key: 'notifications', label: 'Bildirishnomalar', icon: Bell },
            { key: 'support', label: 'Support murojaat', icon: LifeBuoy },
            { key: 'settings', label: 'Sozlamalar & Taqvim', icon: Settings },
          ]
        : portal === 'teacher'
          ? [
              { key: 'dashboard', label: 'Mening Sinfim', icon: LayoutDashboard },
              { key: 'attendance', label: 'Davomat', icon: ClipboardCheck },
              { key: 'notifications', label: 'Bildirishnomalar', icon: Bell },
            ]
          : [
              { key: 'dashboard', label: 'Umumiy ko‘rinish', icon: LayoutDashboard },
              { key: 'schools', label: 'Maktablar & Login', icon: School },
              { key: 'admins', label: 'Boshqaruvchilar', icon: ShieldCheck },
              { key: 'stats', label: 'Statistika', icon: BarChart3 },
              { key: 'chat', label: 'Chatlar', icon: MessageSquare },
              { key: 'notifications', label: 'Audit & Xabarlar', icon: Bell },
              { key: 'support', label: 'Murojaatlar', icon: LifeBuoy },
              { key: 'settings', label: 'Xavfsizlik & Tizim', icon: Settings },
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

  return (
    <div className="h-screen flex overflow-hidden" style={{ background: 'var(--bg-app)' }}>
      {/* Unified Left Sidebar (clean contrast + aligned h-16 top row) */}
      <aside
        className={`flex flex-col border-r shrink-0 transition-all duration-200 select-none ${
          collapsed ? 'w-[68px]' : 'w-60'
        }`}
        style={{ background: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
      >
        {/* Sidebar Top: Brand + Collapse toggle inside sidebar top-right */}
        <div
          className={`h-16 flex items-center shrink-0 ${
            collapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          {!collapsed ? (
            <>
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-indigo-500/30">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div
                    className="text-sm font-bold tracking-tight truncate leading-tight"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    EDUGATE
                  </div>
                  <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {ROLE_LABEL[user.role] || user.role}
                  </div>
                </div>
              </div>
              <button
                onClick={toggleCollapsed}
                title="Panelni yopish"
                aria-label="Panelni yopish"
                className="p-1.5 rounded-lg transition cursor-pointer hover:bg-indigo-500/10"
                style={{ color: 'var(--text-muted)' }}
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </>
          ) : (
            <button
              onClick={toggleCollapsed}
              title="Panelni ochish"
              aria-label="Panelni ochish"
              className="group relative w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center transition cursor-pointer shadow-sm shadow-indigo-500/30"
            >
              <ShieldCheck className="w-4 h-4 transition-opacity duration-150 group-hover:opacity-0" />
              <PanelLeftOpen className="w-4 h-4 absolute transition-opacity duration-150 opacity-0 group-hover:opacity-100" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-2.5 py-2 space-y-1 overflow-y-auto">
          {navItems.map(({ key, label, icon: Icon }) => {
            const active = activeTab === key
            return (
              <button
                key={key}
                onClick={() => onTabChange(key)}
                title={collapsed ? label : undefined}
                className={`w-full flex items-center rounded-xl text-[13px] font-medium transition cursor-pointer ${
                  collapsed ? 'justify-center p-2.5' : 'gap-2.5 px-3 py-2.5 text-left'
                }`}
                style={{
                  background: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && (
                  <>
                    <span className="truncate flex-1">{label}</span>
                    {key === 'notifications' && notifCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-rose-500 text-white leading-none shrink-0">
                        {notifCount}
                      </span>
                    )}
                  </>
                )}
              </button>
            )
          })}
        </nav>
      </aside>

      {/* Main Open Canvas (borderless header aligned exactly at h-16) */}
      <main className="flex-1 overflow-y-auto min-w-0">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 pb-8">
          {/* Integrated Page Header aligned with sidebar h-16 brand row */}
          <div className="h-16 flex items-center justify-between gap-4 mb-2">
            <div className="flex items-center gap-3 min-w-0">
              <h1
                className="text-lg sm:text-xl font-bold tracking-tight truncate"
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
                    background: 'var(--bg-surface)',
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
                  <ChevronDown
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: 'var(--text-muted)' }}
                  />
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
                      onClick={onToggleTheme}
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
          </div>

          {/* Active View Content */}
          <div className="space-y-6">{children}</div>
        </div>
      </main>
    </div>
  )
}
