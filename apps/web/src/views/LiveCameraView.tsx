import { Camera, Radio, ShieldCheck, Video } from 'lucide-react'
import type { Device } from '../types'
import { StatusBadge } from '../components/StatusBadge'

interface LiveCameraViewProps {
  devices: Device[]
}

export function LiveCameraView({ devices }: LiveCameraViewProps) {
  const onlineCount = devices.filter((d) => d.is_online).length

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="surface-card p-4 flex items-center gap-3">
          <Video className="w-5 h-5 text-indigo-500 shrink-0" />
          <div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Jami kameralar
            </div>
            <div className="text-lg font-bold font-mono" style={{ color: 'var(--text-primary)' }}>
              {devices.length}
            </div>
          </div>
        </div>
        <div className="surface-card p-4 flex items-center gap-3">
          <Radio className="w-5 h-5 text-emerald-500 shrink-0" />
          <div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Onlayn oqim
            </div>
            <div className="text-lg font-bold font-mono text-emerald-500">{onlineCount}</div>
          </div>
        </div>
        <div className="surface-card p-4 flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-sky-500 shrink-0" />
          <div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              AI dvigatel
            </div>
            <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              YuNet + SFace
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {devices.map((dev) => (
          <div key={dev.id} className="surface-card overflow-hidden">
            <div
              className="aspect-video flex flex-col items-center justify-center gap-2 p-6 text-center"
              style={{ background: 'var(--bg-elevated)' }}
            >
              <Camera
                className="w-8 h-8"
                style={{ color: dev.is_online ? '#10b981' : 'var(--text-muted)' }}
              />
              <div className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                {dev.is_online
                  ? 'Kamera faol (lokal Edge worker ulangan)'
                  : 'Jonli video oqimi kutilyapti'}
              </div>
              <div className="text-[11px] max-w-xs" style={{ color: 'var(--text-muted)' }}>
                {dev.location_description || dev.ip_address || 'Darvoza / RTSP yoki veb-kamera'}
              </div>
            </div>
            <div
              className="px-4 py-3 border-t flex items-center justify-between gap-2"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                  {dev.name}
                </div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {dev.device_type} · {dev.direction}
                </div>
              </div>
              <StatusBadge status={dev.is_online ? 'ONLINE' : 'OFFLINE'} />
            </div>
          </div>
        ))}
        {devices.length === 0 && (
          <div
            className="surface-card p-10 text-center text-xs md:col-span-2"
            style={{ color: 'var(--text-muted)' }}
          >
            Ushbu maktabga hali kameralar ulanmagan. Kameralar texnik jamoa (<code>/admin</code>)
            tomonidan biriktiriladi.
          </div>
        )}
      </div>
    </div>
  )
}
