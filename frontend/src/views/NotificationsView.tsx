import { useEffect, useState, type FormEvent } from 'react'
import { AlertTriangle, Bell, Send, Trash2 } from 'lucide-react'
import { api } from '../lib/api'
import type { AnnouncementItem, AuditLogItem, NotificationItem, School } from '../types'

interface NotificationsViewProps {
  notifications: NotificationItem[]
  auditLogs: AuditLogItem[]
  schools: School[]
  canSend?: boolean
  showAudit?: boolean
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
}: NotificationsViewProps) {
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([])
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [scope, setScope] = useState<AnnouncementItem['target_scope']>('ALL')
  const [schoolId, setSchoolId] = useState(schools[0]?.id || '')
  const [sending, setSending] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    api.getAnnouncements().then(setAnnouncements).catch(() => {})
  }, [])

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
      setAnnouncements((prev) => [created, ...prev])
      setTitle('')
      setBody('')
      setMsg({ ok: true, text: 'Bildirishnoma muvaffaqiyatli yuborildi.' })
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
    setAnnouncements((prev) => prev.filter((a) => a.id !== id))
  }

  return (
    <div className="space-y-5">
      {/* Compose Announcement (strictly /admin and /edu only) */}
      {canSend && (
        <form onSubmit={handleSend} className="surface-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Send className="w-4 h-4 text-indigo-500" />
            <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Yangi bildirishnoma yuborish
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              className="input-field sm:col-span-2"
              required
              placeholder="Sarlavha (masalan: Ertaga muhim yig‘ilish)"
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
            className="input-field min-h-[90px] resize-y"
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

      {/* Official Announcements */}
      <div className="surface-card overflow-hidden">
        <div
          className="px-5 py-4 border-b flex items-center gap-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <Bell className="w-4 h-4 text-sky-500" />
          <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Rasmiy bildirishnomalar ({announcements.length})
          </h2>
        </div>
        <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
          {announcements.map((a) => (
            <div key={a.id} className="px-5 py-4 space-y-1.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {a.title}
                  </div>
                  <div className="text-[11px] flex flex-wrap items-center gap-2 mt-0.5" style={{ color: 'var(--text-muted)' }}>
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
                {canSend && (
                  <button
                    onClick={() => handleDelete(a.id)}
                    className="p-1.5 rounded-lg hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer shrink-0"
                    style={{ color: 'var(--text-muted)' }}
                    title="O‘chirish"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {a.body}
              </p>
            </div>
          ))}
          {announcements.length === 0 && (
            <div className="px-5 py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Hozircha rasmiy bildirishnomalar yo‘q
            </div>
          )}
        </div>
      </div>

      {/* System Alerts + Audit (Audit strictly /admin only) */}
      <div className={`grid grid-cols-1 gap-4 ${showAudit ? 'lg:grid-cols-2' : ''}`}>
        <div className="surface-card overflow-hidden">
          <div
            className="px-5 py-4 border-b flex items-center gap-2"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Avtomatik ogohlantirishlar
            </h2>
          </div>
          <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {notifications.map((n, idx) => (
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
            {notifications.length === 0 && (
              <div className="px-5 py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Ogohlantirishlar yo‘q
              </div>
            )}
          </div>
        </div>

        {showAudit && (
          <div className="surface-card overflow-hidden">
            <div
              className="px-5 py-4 border-b"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Audit jurnali (faqat /admin)
              </h2>
            </div>
            <div
              className="divide-y max-h-[420px] overflow-y-auto"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {auditLogs.map((a) => (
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
              {auditLogs.length === 0 && (
                <div className="px-5 py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  Audit yozuvlari yo‘q
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
