import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { ArrowDown, ArrowUp, MemoryStick, Wifi } from 'lucide-react'
import { DesktopNote, NoteText } from './DesktopNote'
import { Stretch } from './Stretch'
import { Prism } from './Prism'
import { MusicWidget, openPlayer } from './Music'
import { WidgetGlass, type WidgetBackdrop } from './WidgetGlass'
import { GlassCard } from './components/liquid-glass/glass-card'
import {
  type Widget,
  type Id,
  type Config,
  type Update,
  type Box,
  native,
  noteEditor,
  playerFont,
  useNow,
  useNote,
  displayFor,
  report,
} from './model'

const pad = (n: number) => String(n).padStart(2, '0')
function Dial({ now, seconds }: { now: Date; seconds: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="dial" aria-label={now.toLocaleTimeString()}>
      <circle cx="50" cy="50" r="49" fill="#12112099" stroke="#fff6" strokeWidth=".55" />
      {Array.from({ length: 60 }, (_, i) => (
        <path
          key={i}
          d={i % 5 ? 'M50 4v3' : 'M50 4v7'}
          stroke="currentColor"
          opacity={i % 5 ? 0.6 : 1}
          strokeWidth={i % 5 ? 0.5 : 1.55}
          transform={'rotate(' + i * 6 + ' 50 50)'}
        />
      ))}
      {[
        now.getHours() * 30 + now.getMinutes() / 2,
        now.getMinutes() * 6,
        ...(seconds ? [now.getSeconds() * 6] : []),
      ].map((deg, i) => (
        <path
          key={i}
          strokeLinecap="round"
          strokeWidth={[3.5, 2.1, 1][i]}
          stroke={i === 2 ? '#ff957c' : 'currentColor'}
          transform={'rotate(' + deg + ' 50 50)'}
          d={['M50 54V26', 'M50 55V15', 'M50 59V9'][i]}
        />
      ))}
      <circle cx="50" cy="50" r="2" fill="#ff957c" />
    </svg>
  )
}
export function Clock({
  p,
  mini = false,
  background,
}: {
  p: Widget
  mini?: boolean
  background?: ReactNode
}) {
  const now = useNow(!mini && p.seconds)
  const hour = now.getHours()
  const parts = [pad(p.format24 ? hour : hour % 12 || 12), pad(now.getMinutes())]
  if (p.seconds && !mini) parts.push(pad(now.getSeconds()))
  const date = now.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })
  const label = p.date && !mini && p.face !== 'Prism' && <div className="date">{date}</div>
  const digital = p.face !== 'Analog'
  return (
    <div
      key={p.face}
      className={'clock ' + p.face + (parts.length === 3 ? ' seconds' : '') + (mini ? ' mini' : '')}
    >
      {p.face === 'Prism' ? (
        <Prism time={parts.join(':')} p={p} mini={mini} background={background} />
      ) : p.face === 'Stretch' ? (
        <Stretch
          time={parts.join(':')}
          period={!mini && !p.format24 ? (hour >= 12 ? 'PM' : 'AM') : ''}
          height={mini ? 95 : p.digitHeight}
        />
      ) : digital ? (
        <div className="digits">
          {p.face === 'Flip' ? (
            parts.map((n, i) => (
              <span className="leaf" key={i}>
                <span key={n}>{n}</span>
              </span>
            ))
          ) : (
            <span>{parts.join(':')}</span>
          )}
          {!p.format24 && !mini && <small>{hour >= 12 ? 'PM' : 'AM'}</small>}
        </div>
      ) : (
        <Dial now={now} seconds={p.seconds || mini} />
      )}
      {label}
    </div>
  )
}

type Sample = { used: number; total: number; down: number; up: number }
function useSamples(id: 'memory' | 'network') {
  const [values, set] = useState<Sample[]>([])
  useEffect(() => {
    let alive = true
    const sample = async () => {
      try {
        const v = await invoke<Sample>(id)
        if (alive) set((old) => [...old.slice(-59), v])
      } catch (e) {
        if (alive) report(e)
      }
    }
    if (!native) return
    void sample()
    const timer = setInterval(sample, 1000)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [id])
  return values
}
function Stat({ id, p }: { id: 'memory' | 'network'; p: Widget }) {
  const history = useSamples(id)
  const m = history.at(-1),
    mem = id === 'memory'
  const max = mem ? m?.total || 1 : Math.max(0.1, ...history.flatMap((v) => [v.down, v.up]))
  const line = (key: keyof Sample) =>
    history.map((v, i) => (59 - history.length + 1 + i) * 5 + ',' + (61 - (58 * v[key]) / max)).join(' ')
  return (
    <div className="stat">
      <strong>
        {mem ? (
          <>
            <MemoryStick />
            Оперативная память
          </>
        ) : (
          <>
            <Wifi />
            Интернет
          </>
        )}
      </strong>
      {!native ? (
        <span>Показания доступны в VITRA для Windows</span>
      ) : (
        m && (
          <>
            {mem ? (
              <div>
                <b>{Math.round((m.used / m.total) * 100)}%</b> {m.used.toFixed(1)} из {m.total.toFixed(1)} ГБ
              </div>
            ) : (
              <div className="speeds">
                <ArrowDown />
                {m.down.toFixed(2)} <ArrowUp />
                {m.up.toFixed(2)} <small>Мбит/с</small>
              </div>
            )}
            {p.graph && (
              <svg
                viewBox="0 0 295 64"
                preserveAspectRatio="none"
                className="chart"
                aria-label="Последняя минута"
              >
                {[12, 32, 52].map((y) => (
                  <path key={y} d={'M0 ' + y + 'h295'} stroke="#ffffff30" strokeDasharray="3 4" />
                ))}
                <polyline
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  points={line(mem ? 'used' : 'down')}
                />
                {!mem && <polyline fill="none" stroke="#87ffde" strokeWidth="2.4" points={line('up')} />}
              </svg>
            )}
          </>
        )
      )}
    </div>
  )
}
function Note({ file }: { file: string }) {
  const text = useNote(file)
  return (
    <article className="md">
      <NoteText text={text || '# ' + file.slice(0, -3)} />
    </article>
  )
}
export function WidgetView({
  id,
  p,
  preview = false,
  noteDraft,
  background,
  backdrop,
  desktop = false,
  locked = false,
}: {
  id: Id
  p: Widget
  preview?: boolean
  noteDraft?: string
  background?: ReactNode
  backdrop?: WidgetBackdrop
  desktop?: boolean
  locked?: boolean
}) {
  const a = 1 - p.transparency / 100,
    g = p.glass / 100
  const alpha = a * 0.88
  const vars = {
    '--gloss': g,
    '--frost': p.blur + 'px',
    '--shade': id === 'music' ? a : alpha,
    '--ink': p.color,
    '--face-font': p.font === 'Manrope' ? undefined : p.font,
    fontFamily: id === 'music' ? playerFont(p.font) : p.font === 'Manrope' ? 'Manrope Variable' : p.font,
  } as CSSProperties
  return (
    <div style={vars} className="widget">
      {p.panel && id !== 'music' && p.face !== 'Prism' && (
        <>
          {backdrop?.url ? (
            <WidgetGlass prefs={p} backdrop={backdrop} />
          ) : preview ? (
            <GlassCard
              className="lens rounded-[inherit]"
              tint={alpha}
              blur={p.blur}
              optics={{
                bendMode: 'bezel',
                refraction: 1.55 * g,
                dispersion: g * 0.5,
                light: g * 0.35,
                borderAlpha: g * 0.65,
                dark: { tintColor: '#241c45' },
              }}
            />
          ) : (
            <div className="lens desktop-lens" />
          )}
          {!backdrop?.url && <div className="shine" />}
        </>
      )}
      {id === 'clock' ? (
        <Clock p={p} background={background} />
      ) : id === 'music' ? (
        <MusicWidget inert={!preview && !desktop} prefs={p} backdrop={backdrop} />
      ) : id === 'notes' ? (
        desktop ? (
          <DesktopNote key={p.file} file={p.file} locked={locked} />
        ) : noteDraft !== undefined ? (
          <article className="md">
            <NoteText text={noteDraft || '# ' + p.file.slice(0, -3)} />
          </article>
        ) : (
          <Note file={p.file} />
        )
      ) : (
        <Stat key={id} id={id} p={p} />
      )}
    </div>
  )
}

export function useWallpaper(enabled: boolean) {
  const [src, set] = useState('')
  useEffect(() => {
    if (!enabled || !native) { set(''); return }
    let url = '', generation = 0
    async function refresh() {
      const request = ++generation
      try {
        const bytes = await invoke<ArrayBuffer>('wallpaper')
        if (request !== generation) return
        const next = URL.createObjectURL(new Blob([bytes]))
        if (url) URL.revokeObjectURL(url)
        url = next
        set(url)
      } catch {
        if (request === generation) set('')
      }
    }
    const stop = listen('wallpaper-changed', refresh)
    void refresh()
    return () => {
      ++generation
      void stop.then(unlisten => unlisten())
      if (url) URL.revokeObjectURL(url)
    }
  }, [enabled])
  return enabled ? src : ''
}
export function Floating({ id, config, update }: { id: Id; config: Config; update: Update }) {
  const p = config[id]
  const prism = id === 'clock' && p.face === 'Prism'
  const blur = prism ? p.prismBlur : p.panel ? p.blur : 0
  const wall = useWallpaper(prism ? blur > 0 || p.prismRim > 0 : p.panel && (id === 'music' || blur > 0 || p.glass > 0))
  type Placement = Box & { monitor: string }
  type Gesture = {
    pointer: number
    x: number; y: number; grab: number[]; resize: boolean
    busy: boolean; pending: boolean; released: boolean; last?: Placement
  }
  const start = useRef<Gesture | null>(null)
  const moved = useRef(false)
  const [rect, set] = useState<Placement>(p)
  useEffect(() => {
    start.current = null
    set(p)
  }, [p])
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || e.button !== 0 || start.current) return
    moved.current = false
    if (noteEditor || config.locked) return
    const target = e.target as Element
    if (id === 'music' && target.closest('.transport,.mini-progress')) return
    if (id === 'notes' && !target.closest('.note-grip, .resize')) return
    if (id === 'music') e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const box = e.currentTarget.getBoundingClientRect()
    start.current = {
      pointer: e.pointerId,
      grab: [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height],
      busy: false, pending: false, released: false,
      x: e.screenX,
      y: e.screenY,
      resize: (e.target as HTMLElement).classList.contains('resize'),
    }
  }
  // Serialize window moves so a slow IPC response cannot undo the drop.
  async function drag(s: Gesture) {
    s.busy = true
    try {
      do {
        s.pending = false
        const next = await invoke<Placement | null>('drag', { grab: s.grab, resize: s.resize })
        if (start.current !== s || !next) return
        s.last = next
        set(next)
      } while (s.pending)
    } catch (error) {
      report(error)
    } finally {
      s.busy = false
      if (s.released && start.current === s) finish()
    }
  }
  const move = (e: PointerEvent) => {
    const s = start.current
    if (!s || s.pointer !== e.pointerId || s.released || config.locked) return
    if (!(e.buttons & 1) || !e.currentTarget.hasPointerCapture(e.pointerId)) return finish(e)
    if (id === 'music' && !moved.current && Math.hypot(e.screenX - s.x, e.screenY - s.y) < 5) return
    moved.current = true
    if (s.busy) s.pending = true
    else void drag(s)
  }
  function finish(e?: PointerEvent) {
    const s = start.current
    if (!s || (e && s.pointer !== e.pointerId)) return
    s.released = true
    if (s.busy) return
    start.current = null
    if (s.last && !config.locked) update(id, s.last)
  }
  const display = displayFor(config.displays, rect.monitor)
  const sampledWall =
    prism && wall ? (
      <div
        className="wall-sample"
        style={{
          width: (100 * display.width) / display.scale / rect.w + '%',
          height: (100 * display.height) / display.scale / rect.h + '%',
          left: (-100 * rect.x) / rect.w + '%',
          top: (-100 * rect.y) / rect.h + '%',
          backgroundImage: 'url(' + wall + ')',
          filter: blur ? 'blur(' + blur + 'px)' : undefined,
          opacity: Math.max(p.prismRim / 100, Math.min(0.94, blur / 5)),
        }}
      />
    ) : null
  return (
    <div
      className={
        'floating ' +
        (prism ? 'frameless ' : id === 'notes' ? 'floating-note ' : id === 'music' ? 'floating-music ' : '') +
        (config.locked ? 'locked' : p.centerX ? 'vertical' : '')
      }
      onPointerDown={down}
      onDragStart={id === 'music' ? e => e.preventDefault() : undefined}
      onDragOver={id === 'music' ? e => { e.preventDefault(); e.dataTransfer.dropEffect = 'none' } : undefined}
      onDrop={id === 'music' ? e => e.preventDefault() : undefined}
      onClickCapture={e => {
        if (id === 'music' && moved.current && e.detail) {
          e.preventDefault()
          e.stopPropagation()
        }
      }}
      onClick={(event) => {
        if (id === 'music' && !moved.current && !(event.target as Element).closest('.resize,.transport,.mini-progress,.music-open')) openPlayer()
      }}
      onPointerMove={move}
      onLostPointerCapture={finish}
      onPointerUp={finish}
      onPointerCancel={finish}
    >
      <WidgetView
        p={prism ? { ...p, w: rect.w, h: rect.h } : p}
        id={id}
        desktop
        locked={config.locked}
        background={sampledWall}
        backdrop={{url:wall, display, rect, moving:!!start.current?.last}}
      />
      {!config.locked && !noteEditor && <div className="resize" title="Изменить размер" />}
    </div>
  )
}
