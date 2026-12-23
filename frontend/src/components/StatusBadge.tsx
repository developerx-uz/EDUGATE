interface StatusBadgeProps {
  status: string
}

const MAP: Record<string, { label: string; cls: string }> = {
  ON_TIME: {
    label: "O'z vaqtida",
    cls: 'bg-emerald-500/12 text-emerald-500 border-emerald-500/25',
  },
  LATE: {
    label: 'Kechikdi',
    cls: 'bg-amber-500/12 text-amber-500 border-amber-500/25',
  },
  EARLY_LEAVE: {
    label: 'Erta chiqdi',
    cls: 'bg-orange-500/12 text-orange-500 border-orange-500/25',
  },
  ABSENT: {
    label: 'Kelmadi',
    cls: 'bg-rose-500/12 text-rose-500 border-rose-500/25',
  },
  DAY_OFF: {
    label: 'Dam olish kuni',
    cls: 'bg-sky-500/12 text-sky-400 border-sky-500/25',
  },
  ENTRY: {
    label: 'Kirish',
    cls: 'bg-emerald-500/12 text-emerald-500 border-emerald-500/25',
  },
  EXIT: {
    label: 'Chiqish',
    cls: 'bg-sky-500/12 text-sky-500 border-sky-500/25',
  },
  ONLINE: {
    label: 'Onlayn',
    cls: 'bg-emerald-500/12 text-emerald-500 border-emerald-500/25',
  },
  OFFLINE: {
    label: 'Oflayn',
    cls: 'bg-zinc-500/15 text-zinc-400 border-zinc-500/25',
  },
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const item = MAP[status] || {
    label: status,
    cls: 'bg-zinc-500/15 text-zinc-400 border-zinc-500/25',
  }
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap ${item.cls}`}
    >
      {item.label}
    </span>
  )
}
