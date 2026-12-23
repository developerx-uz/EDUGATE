import { AlertTriangle, Bell } from 'lucide-react'
import type { AuditLogItem, NotificationItem } from '../types'

interface NotificationsViewProps {
  notifications: NotificationItem[]
  auditLogs: AuditLogItem[]
}

export function NotificationsView({ notifications, auditLogs }: NotificationsViewProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="surface-card overflow-hidden">
        <div
          className="px-5 py-4 border-b flex items-center gap-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <Bell className="w-4 h-4 text-indigo-500" />
          <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            So‘nggi bildirishnomalar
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
            <div className="px-5 py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Bildirishnomalar yo‘q
            </div>
          )}
        </div>
      </div>

      <div className="surface-card overflow-hidden">
        <div
          className="px-5 py-4 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Audit jurnali
          </h2>
        </div>
        <div className="divide-y max-h-[520px] overflow-y-auto" style={{ borderColor: 'var(--border-subtle)' }}>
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
            <div className="px-5 py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Audit yozuvlari yo‘q
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
