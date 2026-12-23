import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { AlertTriangle, Bell, Plus, Search, Send, Trash2, X } from 'lucide-react'
import { api } from '../lib/api'
import type { AnnouncementItem, AuditLogItem, NotificationItem, School } from '../types'

interface NotificationsViewProps {
  notifications: NotificationItem[]
  auditLogs: AuditLogItem[]
  schools: School[]
  canSend?: boolean
  showAudit?: boolean
  onAnnouncementsLoaded?: (count: number) => void
}

const SCOPE_LABEL: Record<string, string> = {
  ALL: 'Hammaga',
  SCHOOLS: 'Maktablarga',
  TEACHERS: 'Sinf rahbarlariga',
  SCHOOL: 'Tanlangan maktabga',
}

export function NotificationsView({
  notifications,
  auditLogs,
  schools,
  canSend = false,
  showAudit = false,
  onAnnouncementsLoaded,
}: NotificationsViewProps) {
  const [tab, setTab] = useState<'official' | 'auto' | 'audit'>('official')
  const [search, setSearch] = useState('')
  const [composeOpen, setComposeOpen] = useState(false)
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([])
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [scope, setScope] = useState<AnnouncementItem['target_scope']>('ALL')
  const [schoolId, setSchoolId] = useState(schools[0]?.id || '')
  const [sending, setSending] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    api
      .getAnnouncements()
      .then((list) => {
        setAnnouncements(list)
        onAnnouncementsLoaded?.(list.length)
      })
      .catch(() => {})
  }, [])

  const q = search.trim().toLowerCase()

  const filteredAnnouncements = useMemo(
    () =>
      [...announcements]
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .filter(
          (a) =>
            !q ||
            a.title.toLowerCase().includes(q) ||
            a.body.toLowerCase().includes(q) ||
            a.sender_name.toLowerCase().includes(q),
        ),
    [announcements, q],
  )

  const filteredAuto = useMemo(
    () =>
      notifications.filter(
        (n) =>
          !q ||
          (n.title || '').toLowerCase().includes(q) ||
          n.message.toLowerCase().includes(q),
      ),
    [notifications, q],
  )

  const filteredAudit = useMemo(
    () =>
      auditLogs.filter(
        (a) =>
          !q ||
          a.action.toLowerCase().includes(q) ||
          (a.details || '').toLowerCase().includes(q) ||
          (a.username || '').toLowerCase().includes(q),
      ),
    [auditLogs, q],
  )

  async function handleSend(e: FormEvent) {
    e.preventDefault()
    if (!title.trim() || !body.trim()) return
    setSending(true)
    setMsg(null)
    try {
      const created = await api.createAnnouncement({
        title: title.trim(),
        body: body.trim(),
        target_scope: scope,
        school_id: scope === 'SCHOOL' ? schoolId || schools[0]?.id : undefined,
      })
      const next = [created, ...announcements]
      setAnnouncements(next)
      onAnnouncementsLoaded?.(next.length)
      setTitle('')
      setBody('')
      setComposeOpen(false)
      setTab('official')
      setMsg({ ok: true, text: 'Bildirishnoma yuborildi.' })
    } catch (err) {
      setMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Yuborishda xatolik',
      })
    } finally {
      setSending(false)
    }
  }

  async function handleDelete(id: string) {
    await api.deleteAnnouncement(id)
    const next = announcements.filter((a) => a.id !== id)
    setAnnouncements(next)
    onAnnouncementsLoaded?.(next.length)
  }

  return (
    <div className="space-y-4">
      {/* Unified Top Bar: Search + Tabs (Rasmiy / Avto / Audit) + New Button */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
          <div className="relative flex-1 max-w-xs">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              className="input-field !pl-9"
              placeholder="Qidirish..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div
            className="inline-flex p-1 rounded-xl border w-fit"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              onClick={() => setTab('official')}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition inline-flex items-center gap-1.5"
              style={{
                background: tab === 'official' ? 'var(--accent)' : 'transparent',
                color: tab === 'official' ? '#fff' : 'var(--text-secondary)',
              }}
            >
              Rasmiy
              {announcements.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-rose-500 text-white leading-tight">
                  {announcements.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab('auto')}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition inline-flex items-center gap-1.5"
              style={{
                background: tab === 'auto' ? 'var(--accent)' : 'transparent',
                color: tab === 'auto' ? '#fff' : 'var(--text-secondary)',
              }}
            >
              Avto
              {notifications.length > 0 && (
                <span
                  className="px-1.5 py-0.2 rounded-full text-[10px] font-mono leading-tight"
                  style={{
                    background: tab === 'auto' ? 'rgba(255,255,255,0.22)' : 'var(--bg-hover)',
                    color: tab === 'auto' ? '#fff' : 'var(--text-secondary)',
                  }}
                >
                  {notifications.length}
                </span>
              )}
            </button>
            {showAudit && (
              <button
                type="button"
                onClick={() => setTab('audit')}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition"
                style={{
                  background: tab === 'audit' ? 'var(--accent)' : 'transparent',
                  color: tab === 'audit' ? '#fff' : 'var(--text-secondary)',
                }}
              >
                Audit
              </button>
            )}
          </div>
        </div>

        {canSend && (
          <button
            type="button"
            onClick={() => {
              setMsg(null)
              setComposeOpen((v) => !v)
            }}
            className="btn-primary !w-fit shrink-0"
          >
            {composeOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {composeOpen ? 'Yopish' : 'Yangi xabar'}
          </button>
        )}
      </div>

      {/* Collapsible Compose Form (/admin and /edu only) */}
      {canSend && composeOpen && (
        <form onSubmit={handleSend} className="surface-card p-5 space-y-3 view-animate">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              className="input-field sm:col-span-2"
              required
              placeholder="Sarlavha..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <select
              className="input-field"
              value={scope}
              onChange={(e) => setScope(e.target.value as AnnouncementItem['target_scope'])}
            >
              <option value="ALL">Hammaga</option>
              <option value="SCHOOLS">Barcha maktablarga</option>
              <option value="TEACHERS">Sinf rahbarlariga</option>
              <option value="SCHOOL">Aniq bir maktabga</option>
            </select>
          </div>
          {scope === 'SCHOOL' && (
            <select
              className="input-field max-w-xs"
              value={schoolId}
              onChange={(e) => setSchoolId(e.target.value)}
            >
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
          <textarea
            className="input-field min-h-[84px] resize-y"
            required
            placeholder="Xabar matni..."
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          {msg && (
            <div className={`text-xs ${msg.ok ? 'text-emerald-500' : 'text-rose-500'}`}>
              {msg.text}
            </div>
          )}
          <button type="submit" disabled={sending} className="btn-primary">
            <Send className="w-4 h-4" />
            {sending ? 'Yuborilmoqda...' : 'Yuborish'}
          </button>
        </form>
      )}

      {/* Active Tab Content */}
      {tab === 'official' ? (
        <div key="official" className="surface-card overflow-hidden view-animate">
          <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {filteredAnnouncements.map((a) => (
              <div key={a.id} className="px-5 py-4 space-y-1.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <Bell className="w-4 h-4 text-rose-500 shrink-0" />
                    <span className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {a.title}
                    </span>
                  </div>
                  {canSend && (
                    <button
                      onClick={() => handleDelete(a.id)}
                      className="p-1.5 rounded-lg hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer shrink-0"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-xs leading-relaxed pl-6" style={{ color: 'var(--text-secondary)' }}>
                  {a.body}
                </p>
                <div
                  className="text-[11px] flex flex-wrap items-center gap-2 pl-6 pt-0.5"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span>{a.sender_name}</span>
                  <span>·</span>
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-medium"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    {a.target_scope === 'SCHOOL' && a.school_name
                      ? a.school_name
                      : SCOPE_LABEL[a.target_scope] || a.target_scope}
                  </span>
                  <span>·</span>
                  <span className="font-mono">{a.created_at.replace('T', ' ').slice(0, 16)}</span>
                </div>
              </div>
            ))}
            {filteredAnnouncements.length === 0 && (
              <div className="px-5 py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Rasmiy bildirishnomalar topilmadi
              </div>
            )}
          </div>
        </div>
      ) : tab === 'auto' ? (
        <div key="auto" className="surface-card overflow-hidden view-animate">
          <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {filteredAuto.map((n, idx) => (
              <div key={n.id || idx} className="px-5 py-3.5 flex items-start gap-3">
                <AlertTriangle
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    n.type === 'late' ? 'text-amber-500' : 'text-indigo-500'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                    {n.title || n.message}
                  </div>
                  {n.title && (
                    <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                      {n.message}
                    </div>
                  )}
                  <div className="text-[10px] font-mono mt-1" style={{ color: 'var(--text-muted)' }}>
                    {n.time || n.created_at || ''}
                  </div>
                </div>
              </div>
            ))}
            {filteredAuto.length === 0 && (
              <div className="px-5 py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Avtomatik ogohlantirishlar yo‘q
              </div>
            )}
          </div>
        </div>
      ) : (
        <div key="audit" className="surface-card overflow-hidden view-animate">
          <div className="divide-y max-h-[560px] overflow-y-auto" style={{ borderColor: 'var(--border-subtle)' }}>
            {filteredAudit.map((a) => (
              <div key={a.id} className="px-5 py-3 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold font-mono" style={{ color: 'var(--accent)' }}>
                    {a.action}
                  </span>
                  <span className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                    {a.created_at.replace('T', ' ').slice(0, 19)}
                  </span>
                </div>
                <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {a.details || '—'}
                </div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {a.username || 'system'}
                </div>
              </div>
            ))}
            {filteredAudit.length === 0 && (
              <div className="px-5 py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Audit yozuvlari yo‘q
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
