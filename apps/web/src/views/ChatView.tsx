import { useEffect, useRef, useState, type FormEvent } from 'react'
import { MessageSquare, School, Send, Globe } from 'lucide-react'
import { api } from '../lib/api'
import type { User } from '../types'

type ChatRoom = Awaited<ReturnType<typeof api.getChatRooms>>[number]
type ChatMsg = Awaited<ReturnType<typeof api.getChatMessages>>[number]

interface ChatViewProps {
  currentUser: User
}

export function ChatView({ currentUser }: ChatViewProps) {
  const [rooms, setRooms] = useState<ChatRoom[]>([])
  const [activeRoomId, setActiveRoomId] = useState<string>('general')
  const [messages, setMessages] = useState<ChatMsg[]>([])
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [loadingRooms, setLoadingRooms] = useState(true)
  const bottomRef = useRef<HTMLDivElement>(null)

  async function loadRooms() {
    try {
      const list = await api.getChatRooms()
      setRooms(list)
      if (list.length > 0 && !list.some((r) => r.id === activeRoomId)) {
        setActiveRoomId(list[0].id)
      }
    } finally {
      setLoadingRooms(false)
    }
  }

  async function loadMessages(roomId: string) {
    try {
      const list = await api.getChatMessages(roomId, 120)
      setMessages(list)
    } catch {
      /* ignore transient */
    }
  }

  useEffect(() => {
    void loadRooms()
  }, [])

  useEffect(() => {
    if (!activeRoomId) return
    void loadMessages(activeRoomId)
    const timer = setInterval(() => {
      void loadMessages(activeRoomId)
      void loadRooms()
    }, 4000)
    return () => clearInterval(timer)
  }, [activeRoomId])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  async function handleSend(e: FormEvent) {
    e.preventDefault()
    const clean = text.trim()
    if (!clean || !activeRoomId) return
    setSending(true)
    try {
      const created = await api.sendChatMessage(activeRoomId, clean)
      setMessages((prev) => [...prev, created])
      setText('')
      void loadRooms()
    } finally {
      setSending(false)
    }
  }

  const activeRoom = rooms.find((r) => r.id === activeRoomId)

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 h-[calc(100vh-140px)] min-h-[460px] view-animate">
      {/* Rooms list */}
      <div className="surface-card flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b text-xs font-semibold" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}>
          Suhbat xonalari ({rooms.length})
        </div>
        <div className="flex-1 overflow-y-auto divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
          {loadingRooms ? (
            <p className="p-4 text-xs text-center" style={{ color: 'var(--text-muted)' }}>Yuklanmoqda...</p>
          ) : (
            rooms.map((room) => {
              const isActive = room.id === activeRoomId
              return (
                <button
                  key={room.id}
                  onClick={() => setActiveRoomId(room.id)}
                  className={`w-full text-left px-4 py-3 transition-colors flex items-start gap-2.5 cursor-pointer ${
                    isActive ? 'bg-indigo-500/15' : 'hover:bg-white/5'
                  }`}
                >
                  {room.type === 'GENERAL' ? (
                    <Globe className="w-4 h-4 mt-0.5 text-indigo-400 shrink-0" />
                  ) : (
                    <School className="w-4 h-4 mt-0.5 text-emerald-400 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {room.title}
                    </div>
                    <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {room.last_message || 'Hali xabar yo‘q'}
                    </div>
                  </div>
                </button>
              )
            })
          )}
        </div>
      </div>

      {/* Messages area */}
      <div className="surface-card lg:col-span-2 flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b flex items-center gap-2" style={{ borderColor: 'var(--border-subtle)' }}>
          <MessageSquare className="w-4 h-4 text-indigo-400" />
          <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
            {activeRoom?.title || 'Chat'}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Bu xonada hali xabarlar yo‘q. Birinchi bo‘lib yozing!
            </div>
          ) : (
            messages.map((m) => {
              const mine = m.sender_id === currentUser.id
              return (
                <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-xs space-y-1 ${
                      mine ? 'bg-indigo-600 text-white' : 'border'
                    }`}
                    style={mine ? undefined : { borderColor: 'var(--border-subtle)', background: 'var(--bg-app)' }}
                  >
                    {!mine && (
                      <div className="text-[10px] font-semibold text-indigo-400">
                        {m.sender_name} · {m.sender_role}
                      </div>
                    )}
                    <div className="whitespace-pre-wrap break-words">{m.text}</div>
                    <div className={`text-[10px] font-mono ${mine ? 'text-indigo-200' : 'opacity-50'}`}>
                      {m.created_at.replace('T', ' ').slice(11, 16)}
                    </div>
                  </div>
                </div>
              )
            })
          )}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={handleSend} className="p-3 border-t flex items-center gap-2" style={{ borderColor: 'var(--border-subtle)' }}>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Xabar yozing..."
            className="input-field flex-1"
          />
          <button type="submit" disabled={sending || !text.trim()} className="btn-primary !w-fit shrink-0">
            <Send className="w-4 h-4" />
            Yuborish
          </button>
        </form>
      </div>
    </div>
  )
}
