import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { android, invoke } from './playerPlatform'
import { appName } from './media'
import { useLiquidMorph, useMorphPress } from './LiquidMorph'
import { LiquidGlass } from './LiquidGlass'

type Level = { level: number; muted: boolean }
type Mode = 'simple' | 'compact' | 'lyrics'

// One mixer operation in flight, one replaceable target. A read or an earlier
// write must never pull the thumb away from the pointer.
function useVolume(source: string, demo: boolean) {
  const [value, display] = useState<Level | null>(demo ? {level:68, muted:false} : null)
  const current = useRef(value)
  const pointer = useRef<number | null>(null)
  const write = useRef((_next: Level) => {})
  const refresh = useRef(() => {})
  useEffect(() => {
    let active = true, busy = false, timer = 0, frame = 0
    let pending: Level | undefined
    function show(next: Level | null) {
      if (next?.level === current.current?.level && next?.muted === current.current?.muted) return
      current.current = next
      display(next)
    }
    async function sync() {
      if (!active || busy || demo) return
      clearTimeout(timer)
      if (!pending && (pointer.current !== null || document.hidden)) return
      cancelAnimationFrame(frame)
      frame = 0
      busy = true
      const target = pending
      pending = undefined
      try {
        const next = await invoke<Level | null>('media_volume', {source, target})
        if (active && !pending && pointer.current === null) show(next ?? null)
      } catch {
        // A failed write gets a fresh read. Keep newer input queued.
        if (active && !pending && pointer.current === null && !target) show(null)
      } finally {
        busy = false
        if (active && pending) void sync()
        else if (active && pointer.current === null && !document.hidden) {
          timer = window.setTimeout(sync, current.current ? (android ? 500 : 120) : 1200)
        }
      }
    }
    refresh.current = sync
    write.current = next => {
      if (next.level === current.current?.level && next.muted === current.current.muted) return
      show(next)
      if (demo) return
      pending = next
      if (busy || frame) return
      if (pointer.current === null) void sync()
      else frame = requestAnimationFrame(sync)
    }
    void sync()
    window.addEventListener('focus', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      active = false
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      window.removeEventListener('focus', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [source, demo])
  return {value, current, write, pointer, refresh}
}

// Keep the speaker in place and reveal each wave independently, including
// when the direction changes halfway through a transition.
function Speaker({level, side}: {level: number; side?: 'min' | 'max'}) {
  const waves = Math.ceil(level * 3 / 100)
  return <svg viewBox="0 0 28 24" fill="none" stroke="currentColor" strokeLinecap="round"
    aria-hidden="true" className={side === 'min' ? 'volume-min' : 'volume-icon'}>
    <path fill="currentColor" stroke="none" d="M2 9a1.6 1.6 0 0 1 1.6-1.6h2.6L11 3a1.2 1.2 0 0 1 2 .9v16.2a1.2 1.2 0 0 1-2 .9l-4.8-4.4H3.6A1.6 1.6 0 0 1 2 15Z"/>
    {side !== 'min' && <>
      <path data-on={waves >= 1} d="M16.5 9.2a5 5 0 0 1 0 5.6"/>
      <path data-on={waves >= 2} d="M20 6.4a9 9 0 0 1 0 11.2"/>
      <path data-on={waves >= 3} d="M23.4 3.6a13 13 0 0 1 0 16.8"/>
    </>}
    {side !== 'max' && <path data-on={!level} d="m17.5 9 6 6m0-6-6 6"/>}
  </svg>
}

export function Volume({mode, source, demo}: {mode: Mode; source: string; demo: boolean}) {
  const {value, current, write, pointer, refresh} = useVolume(source,demo)
  const [open, expand] = useState(false)
  const [preview, scrub] = useState<number | null>(null)
  const [dragging, drag] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const slider = useRef<HTMLInputElement>(null)
  const panel = () => root.current?.querySelector<HTMLElement>('.volume-pop')
  const shown = useLiquidMorph(open, {panel, anchor:() => trigger.current, floating:true})
  const press = useMorphPress(open, panel, () => expand(!open), () => expand(false), ratio => set(100 * ratio))
  const simple = mode === 'simple', vertical = mode === 'compact'
  const level = value?.level ?? 0
  const audible = value?.muted ? 0 : level
  const name = demo ? 'Пример без звука' : android ? 'Громкость мультимедиа' : appName(source)
  const title = value ? name + ' · ' + (value.muted ? 'Звук выключен' : level + '%') : 'Громкость недоступна · ' + name
  function set(level: number) {
    if (current.current) write.current({level:Math.round(Math.max(0, Math.min(100, level))), muted:false})
  }
  function mute() {
    const now = current.current
    if (now) write.current({...now, muted:!now.muted})
  }
  function finish(e?: PointerEvent<HTMLInputElement>) {
    if (pointer.current === null || (e && pointer.current !== e.pointerId)) return
    pointer.current = null
    scrub(null)
    drag(false)
    refresh.current()
  }
  useEffect(() => { expand(false) }, [mode])
  useEffect(() => {
    finish()
    const blur = () => finish()
    window.addEventListener('blur', blur)
    return () => window.removeEventListener('blur', blur)
  }, [open, mode])
  useEffect(() => {
    if (!open) return
    refresh.current()
    slider.current?.focus({preventScroll:true})
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) expand(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      e.preventDefault()
      expand(false)
      trigger.current?.focus({preventScroll:true})
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape, true)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape, true)
    }
  }, [open])
  useEffect(() => {
    const el = root.current!
    function wheel(e: WheelEvent) {
      if (!current.current || !e.deltaY || e.ctrlKey) return
      e.preventDefault()
      if (pointer.current === null) set(current.current.level - Math.sign(e.deltaY) * 2)
    }
    el.addEventListener('wheel',wheel,{passive:false})
    return () => el.removeEventListener('wheel',wheel)
  }, [])
  // Use native range input for keyboard, touch and capture. Only round for
  // Windows and the percentage label, so wide tracks move pixel by pixel.
  const range = <div className="volume-slider" data-dragging={dragging}
    style={{'--level':(preview ?? level)+'%'} as CSSProperties}>
    <div className="volume-track" aria-hidden="true"><div className="volume-fill"/></div>
    {!vertical && <div className="volume-thumb" aria-hidden="true"/>}
    <input ref={slider} type="range" min="0" max="100" step="any" value={preview ?? level} data-glass-item=""
      disabled={!value} aria-label="Громкость" aria-orientation={vertical ? 'vertical' : 'horizontal'}
      aria-valuetext={value?.muted ? 'Звук выключен' : level + '%'}
      onPointerDown={e => {
        if (!value || !e.isPrimary || e.button !== 0) return
        pointer.current = e.pointerId
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={e => { if (pointer.current === e.pointerId) drag(true) }}
      onPointerUp={finish} onLostPointerCapture={finish} onPointerCancel={finish}
      onChange={e => {
        const next = e.target.valueAsNumber
        if (pointer.current !== null) scrub(next)
        set(next)
      }}/>
  </div>
  const muteKey = <button type="button" className="volume-mute" onClick={mute} disabled={!value}
    aria-label={value?.muted ? 'Включить звук' : 'Выключить звук'} aria-pressed={!!value?.muted}>
    <Speaker level={audible} side={simple ? 'min' : undefined}/>
  </button>
  return <div ref={root} className={'volume-control vol-' + mode} title={title} data-muted={!!value?.muted}>
    {simple ? <>{muteKey}{range}<Speaker level={audible} side="max"/></> : <>
      <button ref={trigger} type="button" className="volume-button" aria-label="Регулятор громкости"
        aria-expanded={open} {...press}><Speaker level={audible}/></button>
      {shown && <LiquidGlass as="div" surface="popup" className="volume-pop" role="group" aria-label="Громкость">
        {value ? <>
          {vertical ? <Speaker level={audible}/> : muteKey}
          {range}<span>{level}%</span>
        </> : <span>Громкость недоступна</span>}
      </LiquidGlass>}
    </>}
  </div>
}
