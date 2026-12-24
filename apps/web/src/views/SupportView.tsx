import { useEffect, useState, type FormEvent } from 'react'
import { LifeBuoy, MessageSquare, Send } from 'lucide-react'
import { api } from '../lib/api'
import type { SupportTicketItem } from '../types'

interface SupportViewProps {
  isAdmin: boolean
}

const STATUS_STYLE: Record<string, { label: string; cls: string }> = {
  OPEN: {
    label: 'Ochiq',
    cls: 'bg-amber-500/12 text-amber-500 border-amber-500/25',
  },
  ANSWERED: {
    label: 'Javob berildi',
    cls: 'bg-emerald-500/12 text-emerald-500 border-emerald-500/25',
  },
  CLOSED: {
    label: 'Yopildi',
    cls: 'bg-zinc-500/15 text-zinc-400 border-zinc-500/25',
  },
}

export function SupportView({ isAdmin }: SupportViewProps) {
  const [tickets, setTickets] = useState<SupportTicketItem[]>([])
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [draftReplies, setDraftReplies] = useState<Record<string, string>>({})

  useEffect(() => {
    api.getSupportTickets().then(setTickets).catch(() => {})
  }, [])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!subject.trim() || !message.trim()) return
    setSending(true)
    setMsg(null)
    try {
      const created = await api.createSupportTicket({
        subject: subject.trim(),
        message: message.trim(),
      })
      setTickets((prev) => [created, ...prev])
      setSubject('')
      setMessage('')
      setMsg({ ok: true, text: 'Murojaatingiz texnik jamoaga yuborildi.' })
    } catch (err) {
      setMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Yuborishda xatolik',
      })
    } finally {
      setSending(false)
    }
  }

  async function handleReply(ticket: SupportTicketItem, status: SupportTicketItem['status']) {
    const replyText = (draftReplies[ticket.id] ?? ticket.reply_text ?? '').trim()
    const updated = await api.replySupportTicket(ticket.id, {
      reply_text: replyText || undefined,
      status,
    })
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticket.id
          ? {
              ...t,
              status: updated.status,
              reply_text: updated.reply_text,
              replied_by: updated.replied_by,
              updated_at: updated.updated_at,
            }
          : t,
      ),
    )
  }

  return (
    <div className="space-y-5 max-w-4xl">
      {/* New Ticket Form (/school and /edu) */}
      {!isAdmin && (
        <form onSubmit={handleSubmit} className="surface-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <LifeBuoy className="w-4 h-4 text-indigo-500" />
            <div>
              <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Support — Texnik jamoaga murojaat
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Kamera nosozligi, login muammosi yoki takliflaringizni yozing
              </p>
            </div>
          </div>

          <input
            className="input-field"
            required
            placeholder="Mavzu (masalan: Darvoza kamerasi oflayn)"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
          <textarea
            className="input-field min-h-[100px] resize-y"
            required
            placeholder="Muammoni qisqacha tasvirlab bering..."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
          {msg && (
            <div className={`text-xs ${msg.ok ? 'text-emerald-500' : 'text-rose-500'}`}>
              {msg.text}
            </div>
          )}
          <button type="submit" disabled={sending} className="btn-primary">
            <Send className="w-4 h-4" />
            {sending ? 'Yuborilmoqda...' : 'Murojaat yuborish'}
          </button>
        </form>
      )}

      {/* Tickets List */}
      <div className="surface-card overflow-hidden">
        <div
          className="px-5 py-4 border-b flex items-center gap-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <MessageSquare className="w-4 h-4 text-sky-500" />
          <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            {isAdmin ? `Kelgan murojaatlar (${tickets.length})` : `Mening murojaatlarim (${tickets.length})`}
          </h2>
        </div>

        <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
          {tickets.map((t) => {
            const st = STATUS_STYLE[t.status] || STATUS_STYLE.OPEN
            return (
              <div key={t.id} className="px-5 py-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {t.subject}
                    </div>
                    <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {t.sender_name}
                      {t.school_name ? ` · ${t.school_name}` : ''} ·{' '}
                      <span className="font-mono">{t.created_at.replace('T', ' ').slice(0, 16)}</span>
                    </div>
                  </div>
                  <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium border shrink-0 ${st.cls}`}>
                    {st.label}
                  </span>
                </div>

                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {t.message}
                </p>

                {t.reply_text && (
                  <div className="surface-elevated p-3 space-y-1">
                    <div className="text-[10px] font-semibold text-emerald-500">
                      Javob — {t.replied_by || 'Support'}
                    </div>
                    <div className="text-xs" style={{ color: 'var(--text-primary)' }}>
                      {t.reply_text}
                    </div>
                  </div>
                )}

                {isAdmin && (
                  <div className="space-y-2 pt-1">
                    <textarea
                      className="input-field min-h-[68px] resize-y !text-xs"
                      placeholder="Javob yozing..."
                      value={draftReplies[t.id] ?? t.reply_text ?? ''}
                      onChange={(e) =>
                        setDraftReplies((prev) => ({ ...prev, [t.id]: e.target.value }))
                      }
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleReply(t, 'ANSWERED')}
                        className="btn-primary !py-1.5 !text-xs"
                      >
                        Javob yuborish
                      </button>
                      {t.status !== 'CLOSED' && (
                        <button
                          type="button"
                          onClick={() => handleReply(t, 'CLOSED')}
                          className="btn-secondary !py-1.5 !text-xs"
                        >
                          Yopish
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
          {tickets.length === 0 && (
            <div className="px-5 py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Hozircha murojaatlar yo‘q
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
