import { useCallback, useEffect, useState } from 'react'
import { api } from './lib/api'
import type {
  AuditLogItem,
  DailyAttendanceSummary,
  DashboardStats,
  Device,
  NotificationItem,
  School,
  Student,
  User,
  WeeklyStatPoint,
} from './types'
import { LoginView } from './components/LoginView'
import { Shell, type TabKey } from './components/Shell'
import { DashboardView } from './views/DashboardView'
import { AttendanceView } from './views/AttendanceView'
import { SchoolsView } from './views/SchoolsView'
import { StudentsView } from './views/StudentsView'
import { DevicesView } from './views/DevicesView'
import { NotificationsView } from './views/NotificationsView'
import { SettingsView } from './views/SettingsView'

export function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('edugate_ui_theme')
    return saved === 'light' ? 'light' : 'dark'
  })
  const [user, setUser] = useState<User | null>(null)
  const [checkingAuth, setCheckingAuth] = useState(true)
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard')
  const [refreshing, setRefreshing] = useState(false)

  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [weekly, setWeekly] = useState<WeeklyStatPoint[]>([])
  const [schools, setSchools] = useState<School[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [devices, setDevices] = useState<Device[]>([])
  const [summary, setSummary] = useState<DailyAttendanceSummary | null>(null)
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([])

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'dark') root.classList.add('dark')
    else root.classList.remove('dark')
    localStorage.setItem('edugate_ui_theme', theme)
  }, [theme])

  const loadAll = useCallback(async () => {
    setRefreshing(true)
    try {
      const today = new Date().toISOString().slice(0, 10)
      const [st, wk, sc, stu, dev, sum, notif, aud] = await Promise.all([
        api.getStats().catch(() => null),
        api.getWeeklyStats().catch(() => []),
        api.getSchools().catch(() => []),
        api.getStudents().catch(() => []),
        api.getDevices().catch(() => []),
        api.getDailySummary({ date: today }).catch(() => null),
        api.getNotifications().catch(() => []),
        api.getAuditLogs().catch(() => []),
      ])
      if (st) setStats(st)
      if (Array.isArray(wk)) setWeekly(wk)
      if (Array.isArray(sc)) setSchools(sc)
      if (Array.isArray(stu)) setStudents(stu)
      if (Array.isArray(dev)) setDevices(dev)
      if (sum) setSummary(sum)
      if (Array.isArray(notif)) setNotifications(notif)
      if (Array.isArray(aud)) setAuditLogs(aud)
    } finally {
      setRefreshing(false)
    }
  }, [])

  const bootstrap = useCallback(async () => {
    if (!api.getToken()) {
      setUser(null)
      setCheckingAuth(false)
      return
    }
    try {
      const me = await api.getMe()
      setUser(me)
      await loadAll()
    } catch {
      api.setToken('')
      setUser(null)
    } finally {
      setCheckingAuth(false)
    }
  }, [loadAll])

  useEffect(() => {
    bootstrap()
  }, [bootstrap])

  function handleLogout() {
    api.setToken('')
    setUser(null)
    setActiveTab('dashboard')
  }

  function toggleTheme() {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
  }

  if (checkingAuth) {
    return (
      <div
        className="h-screen flex items-center justify-center text-xs"
        style={{ background: 'var(--bg-app)', color: 'var(--text-muted)' }}
      >
        Yuklanmoqda...
      </div>
    )
  }

  if (!user) {
    return <LoginView onSuccess={bootstrap} theme={theme} onToggleTheme={toggleTheme} />
  }

  const canEdit = user.role !== 'MINISTRY_VIEWER'
  const isSuperadmin = user.role === 'SUPERADMIN' || Boolean(user.is_superadmin)
  const isSchoolAdmin = user.role === 'SCHOOL_ADMIN'

  return (
    <Shell
      user={user}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onLogout={handleLogout}
      onRefresh={loadAll}
      refreshing={refreshing}
      theme={theme}
      onToggleTheme={toggleTheme}
    >
      {activeTab === 'dashboard' && (
        <DashboardView
          stats={stats}
          weekly={weekly}
          schools={schools}
          summary={summary}
          onNavigate={setActiveTab}
        />
      )}
      {activeTab === 'attendance' && (
        <AttendanceView schools={schools} isSchoolAdmin={isSchoolAdmin} />
      )}
      {activeTab === 'schools' && (
        <SchoolsView
          schools={schools}
          canEdit={canEdit}
          isSuperadmin={isSuperadmin}
          onReload={loadAll}
        />
      )}
      {activeTab === 'students' && (
        <StudentsView
          students={students}
          schools={schools}
          canEdit={canEdit}
          isSchoolAdmin={isSchoolAdmin}
          onReload={loadAll}
        />
      )}
      {activeTab === 'devices' && (
        <DevicesView
          devices={devices}
          schools={schools}
          canEdit={canEdit}
          isSchoolAdmin={isSchoolAdmin}
          onReload={loadAll}
        />
      )}
      {activeTab === 'notifications' && (
        <NotificationsView notifications={notifications} auditLogs={auditLogs} />
      )}
      {activeTab === 'settings' && <SettingsView canEdit={canEdit} />}
    </Shell>
  )
}

export default App
