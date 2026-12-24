import { useCallback, useEffect, useState } from 'react'
import { Landmark, Moon, School as SchoolIcon, ShieldCheck, Sun, User as UserIcon } from 'lucide-react'
import { api } from './lib/api'
import type {
  AuditLogItem,
  DailyAttendanceSummary,
  DashboardStats,
  Device,
  NotificationItem,
  PortalMode,
  School,
  Student,
  SystemHealth,
  Teacher,
  User,
  WeeklyStatPoint,
} from './types'
import { LoginView } from './components/LoginView'
import { Shell, type TabKey } from './components/Shell'
import { DashboardView } from './views/DashboardView'
import { AttendanceView } from './views/AttendanceView'
import { SchoolsView } from './views/SchoolsView'
import { SchoolDetailView } from './views/SchoolDetailView'
import { StudentsView } from './views/StudentsView'
import { TeachersView } from './views/TeachersView'
import { DevicesView } from './views/DevicesView'
import { AdminsView } from './views/AdminsView'
import { StatsView } from './views/StatsView'
import { ChatView } from './views/ChatView'
import { LiveCameraView } from './views/LiveCameraView'
import { NotificationsView } from './views/NotificationsView'
import { SupportView } from './views/SupportView'
import { SettingsView } from './views/SettingsView'
import { ProfileView } from './views/ProfileView'

function detectPortal(pathname: string): PortalMode | null {
  const p = pathname.toLowerCase()
  if (p.startsWith('/admin')) return 'admin'
  if (p.startsWith('/edu') || p.startsWith('/monitoring') || p.startsWith('/mmtv')) return 'edu'
  if (p.startsWith('/school') || p.startsWith('/maktab') || p.startsWith('/journal')) return 'school'
  if (p.startsWith('/teacher') || p.startsWith('/ustoz')) return 'teacher'
  return null
}

function expectedRole(portal: PortalMode): User['role'] {
  if (portal === 'admin') return 'SUPERADMIN'
  if (portal === 'edu') return 'MINISTRY_VIEWER'
  if (portal === 'teacher') return 'TEACHER'
  return 'SCHOOL_ADMIN'
}

function PortalGateway({
  theme,
  onToggleTheme,
  onSelect,
}: {
  theme: 'dark' | 'light'
  onToggleTheme: () => void
  onSelect: (p: PortalMode) => void
}) {
  const portals: {
    key: PortalMode
    path: string
    title: string
    desc: string
    accent: string
    Icon: typeof ShieldCheck
  }[] = [
    {
      key: 'admin',
      path: '/admin',
      title: 'Developer / Superadmin',
      desc: 'Tizimni to‘liq boshqarish, maktablar, kameralar va barcha sozlamalar.',
      accent: '#6366f1',
      Icon: ShieldCheck,
    },
    {
      key: 'edu',
      path: '/edu',
      title: 'Xalq Ta’limi Vazirligi',
      desc: 'Barcha maktablar bo‘yicha faqat ko‘rish (Read-Only) monitoring portali.',
      accent: '#0ea5e9',
      Icon: Landmark,
    },
    {
      key: 'school',
      path: '/school',
      title: 'Maktab kabineti',
      desc: 'O‘z maktabingiz sinflari, o‘quvchilari va o‘qituvchilari loginlari.',
      accent: '#10b981',
      Icon: SchoolIcon,
    },
    {
      key: 'teacher',
      path: '/teacher',
      title: 'Sinf rahbari kabineti',
      desc: 'Faqat o‘z sinfingiz o‘quvchilari va kunlik davomatini kuzatish.',
      accent: '#f59e0b',
      Icon: UserIcon,
    },
  ]

  return (
    <div
      className="min-h-screen flex flex-col justify-between p-6 sm:p-10"
      style={{ background: 'var(--bg-app)' }}
    >
      <div className="flex items-center justify-between max-w-4xl w-full mx-auto">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <span className="font-bold text-base tracking-tight" style={{ color: 'var(--text-primary)' }}>
            EDUGATE
          </span>
        </div>
        <button onClick={onToggleTheme} className="btn-secondary !px-2.5 !py-2" title="Mavzu">
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      <div className="max-w-4xl w-full mx-auto my-auto py-12 space-y-8">
        <div className="text-center space-y-2">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Kirish portalini tanlang
          </h1>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Har bir bo‘lim alohida xavfsiz manzil va alohida kirish oynasiga ega.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {portals.map(({ key, path, title, desc, accent, Icon }) => (
            <button
              key={key}
              onClick={() => onSelect(key)}
              className="surface-card surface-card-hover p-6 text-left flex flex-col gap-4 cursor-pointer"
            >
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center"
                style={{ background: `${accent}1c`, color: accent }}
              >
                <Icon className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {title}
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {desc}
                </p>
              </div>
              <div className="mt-auto text-xs font-mono font-semibold" style={{ color: accent }}>
                {path} →
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="text-center text-xs" style={{ color: 'var(--text-muted)' }}>
        EDUGATE • Alohida portal arxitekturasi
      </div>
    </div>
  )
}

export function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('edugate_ui_theme')
    return saved === 'light' ? 'light' : 'dark'
  })
  const [portal, setPortal] = useState<PortalMode | null>(() =>
    detectPortal(window.location.pathname),
  )
  const [user, setUser] = useState<User | null>(null)
  const [checkingAuth, setCheckingAuth] = useState(true)
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard')
  const [selectedSchool, setSelectedSchool] = useState<School | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [weekly, setWeekly] = useState<WeeklyStatPoint[]>([])
  const [schools, setSchools] = useState<School[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [teachers, setTeachers] = useState<Teacher[]>([])
  const [devices, setDevices] = useState<Device[]>([])
  const [summary, setSummary] = useState<DailyAttendanceSummary | null>(null)
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [announcementCount, setAnnouncementCount] = useState(0)
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([])
  const [health, setHealth] = useState<SystemHealth | null>(null)

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'dark') root.classList.add('dark')
    else root.classList.remove('dark')
    localStorage.setItem('edugate_ui_theme', theme)
  }, [theme])

  useEffect(() => {
    const onPop = () => setPortal(detectPortal(window.location.pathname))
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  function navigatePortal(next: PortalMode) {
    window.history.pushState({}, '', `/${next}`)
    setPortal(next)
    setActiveTab('dashboard')
  }

  const loadAll = useCallback(async () => {
    setRefreshing(true)
    try {
      const today = new Date().toISOString().slice(0, 10)
      const [st, wk, sc, stu, tch, dev, sum, notif, ann, aud, hlth] = await Promise.all([
        api.getStats().catch(() => null),
        api.getWeeklyStats().catch(() => []),
        api.getSchools().catch(() => []),
        api.getStudents().catch(() => []),
        api.getTeachers().catch(() => []),
        api.getDevices().catch(() => []),
        api.getDailySummary({ date: today }).catch(() => null),
        api.getNotifications().catch(() => []),
        api.getAnnouncements().catch(() => []),
        api.getAuditLogs().catch(() => []),
        api.getHealth().catch(() => null),
      ])
      if (st) setStats(st)
      if (Array.isArray(wk)) setWeekly(wk)
      if (Array.isArray(sc)) setSchools(sc)
      if (Array.isArray(stu)) setStudents(stu)
      if (Array.isArray(tch)) setTeachers(tch)
      if (Array.isArray(dev)) setDevices(dev)
      if (sum) setSummary(sum)
      if (Array.isArray(notif)) setNotifications(notif)
      if (Array.isArray(ann)) setAnnouncementCount(ann.length)
      if (Array.isArray(aud)) setAuditLogs(aud)
      if (hlth) setHealth(hlth)
    } finally {
      setRefreshing(false)
    }
  }, [])

  const bootstrap = useCallback(async () => {
    if (!portal) {
      setCheckingAuth(false)
      return
    }
    if (!api.getToken()) {
      setUser(null)
      setCheckingAuth(false)
      return
    }
    setCheckingAuth(true)
    try {
      const me = await api.getMe()
      if (me.role !== expectedRole(portal)) {
        setUser(null)
      } else {
        setUser(me)
        await loadAll()
      }
    } catch {
      api.setToken('')
      setUser(null)
    } finally {
      setCheckingAuth(false)
    }
  }, [loadAll, portal])

  useEffect(() => {
    bootstrap()
  }, [bootstrap])

  function handleLogout() {
    api.setToken('')
    setUser(null)
    setSelectedSchool(null)
    setActiveTab('dashboard')
  }

  function toggleTheme() {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
  }

  if (!portal) {
    return (
      <PortalGateway theme={theme} onToggleTheme={toggleTheme} onSelect={navigatePortal} />
    )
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
    return (
      <LoginView
        portal={portal}
        onSuccess={bootstrap}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    )
  }

  const canEdit = user.role !== 'MINISTRY_VIEWER'
  const isSuperadmin = user.role === 'SUPERADMIN' || Boolean(user.is_superadmin)
  const isSchoolAdmin = user.role === 'SCHOOL_ADMIN'

  function handleNavigate(tab: TabKey) {
    if (
      portal === 'edu' &&
      (tab === 'devices' || tab === 'live_camera' || tab === 'teachers' || tab === 'settings')
    )
      return
    if (portal === 'school' && (tab === 'schools' || tab === 'devices')) return
    if (
      portal === 'teacher' &&
      tab !== 'dashboard' &&
      tab !== 'attendance' &&
      tab !== 'notifications' &&
      tab !== 'profile'
    )
      return
    if (tab !== 'schools') setSelectedSchool(null)
    setActiveTab(tab)
  }

  return (
    <Shell
      user={user}
      portal={portal}
      activeTab={activeTab}
      onTabChange={handleNavigate}
      onLogout={handleLogout}
      onRefresh={loadAll}
      refreshing={refreshing}
      theme={theme}
      onToggleTheme={toggleTheme}
      notifCount={announcementCount}
    >
      {activeTab === 'dashboard' && (
        <DashboardView
          portal={portal}
          stats={stats}
          weekly={weekly}
          schools={schools}
          devices={devices}
          auditLogs={auditLogs}
          health={health}
          summary={summary}
          onNavigate={handleNavigate}
        />
      )}
      {activeTab === 'attendance' && (
        <AttendanceView
          portal={portal}
          schools={schools}
          students={students}
          assignedClass={user.assigned_class}
        />
      )}
      {activeTab === 'schools' && portal !== 'school' && (
        selectedSchool ? (
          <SchoolDetailView
            school={selectedSchool}
            onBack={() => setSelectedSchool(null)}
          />
        ) : (
          <SchoolsView
            schools={schools}
            canEdit={canEdit}
            isSuperadmin={isSuperadmin}
            onReload={loadAll}
            onSelectSchool={setSelectedSchool}
          />
        )
      )}
      {activeTab === 'classes' && portal === 'school' && schools[0] && (
        <SchoolDetailView school={schools[0]} hideBack canEditClassSettings />
      )}
      {activeTab === 'students' && (
        <StudentsView
          students={students}
          schools={schools}
          canEdit={isSchoolAdmin}
          isSchoolAdmin={isSchoolAdmin}
          onReload={loadAll}
        />
      )}
      {activeTab === 'teachers' && portal !== 'edu' && (
        <TeachersView
          teachers={teachers}
          schools={schools}
          canEdit={isSchoolAdmin}
          isSchoolAdmin={isSchoolAdmin}
          onReload={loadAll}
        />
      )}
      {activeTab === 'admins' && portal === 'admin' && <AdminsView />}
      {activeTab === 'stats' && (portal === 'admin' || portal === 'edu') && (
        <StatsView stats={stats} weekly={weekly} />
      )}
      {activeTab === 'chat' && <ChatView currentUser={user} />}
      {activeTab === 'devices' && portal === 'admin' && (
        <DevicesView
          devices={devices}
          schools={schools}
          canEdit={canEdit}
          isSchoolAdmin={isSchoolAdmin}
          onReload={loadAll}
        />
      )}
      {activeTab === 'live_camera' && portal === 'school' && (
        <LiveCameraView devices={devices} />
      )}
      {activeTab === 'notifications' && (
        <NotificationsView
          notifications={notifications}
          auditLogs={auditLogs}
          schools={schools}
          canSend={portal === 'admin' || portal === 'edu'}
          showAudit={portal === 'admin'}
          onAnnouncementsLoaded={setAnnouncementCount}
        />
      )}
      {activeTab === 'support' && portal !== 'teacher' && (
        <SupportView isAdmin={portal === 'admin'} />
      )}
      {activeTab === 'settings' && portal !== 'edu' && (
        <SettingsView
          canEdit={canEdit}
          isSuperadmin={isSuperadmin}
          schools={schools}
          userSchoolName={user.school_name}
        />
      )}
      {activeTab === 'profile' && (
        <ProfileView
          user={user}
          onUserUpdated={setUser}
          onBack={() => setActiveTab('dashboard')}
        />
      )}
    </Shell>
  )
}

export default App
