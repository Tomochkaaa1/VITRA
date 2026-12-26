import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { Volume as Quiet, Volume1, Volume2, VolumeX } from 'lucide-react'
import { appName } from './media'

type Level = { level: number; muted: boolean }
type Mode = 'simple' | 'compact' | 'lyrics'

// A single request at a time. While dragging, keep only the latest target.
function useVolume(source: string, demo: boolean) {
  const [value, display] = useState<Level | null>(demo ? {level:68, muted:false} : null)
  const current = useRef(value)
  const write = useRef((_next: Level) => {})
  useEffect(() => {
    let active = true, busy = false, timer = 0
    let pending: Level | undefined
    function show(next: Level | null) {
      current.current = next
      display(next)
    }
    async function sync() {
      if (!active || busy || demo) return
      clearTimeout(timer)
      busy = true
      const target = pending
      pending = undefined
      try {
        const next = await invoke<Level>('media_volume', {source, target})
        if (active && !pending) show(next ?? null)
      } catch {
        if (active) { pending = undefined; show(null) }
      } finally {
        busy = false
        if (active) timer = window.setTimeout(sync, pending ? 16 : current.current ? 1000 : 2000)
      }
    }
    write.current = next => {
      show(next)
      if (demo) return
      pending = next
      if (!busy) { clearTimeout(timer); timer = window.setTimeout(sync, 16) }
    }
    void sync()
    window.addEventListener('focus', sync)
    return () => {
      active = false
      clearTimeout(timer)
      window.removeEventListener('focus', sync)
    }
  }, [source, demo])
  return {value, current, write}
}

export function Volume({mode, source, demo}: {mode: Mode; source: string; demo: boolean}) {
  const {value, current, write} = useVolume(source,demo)
  const [open, expand] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const slider = useRef<HTMLInputElement>(null)
  const simple = mode === 'simple', vertical = mode === 'compact'
  const level = value?.level ?? 0
  const silent = !value || value.muted || !level
  const Icon = silent ? VolumeX : level < 45 ? Volume1 : Volume2
  const name = demo ? 'Пример без звука' : appName(source)
  const title = value ? name + ' · ' + (value.muted ? 'Звук выключен' : level + '%') : 'Громкость недоступна · ' + name
  function set(level: number) {
    if (current.current) write.current({level:Math.max(0, Math.min(100, level)), muted:false})
  }
  function mute() {
    if (value) write.current({level, muted:!value.muted})
  }
  useEffect(() => { expand(false) }, [mode])
  useEffect(() => {
    if (!open) return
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
      set(current.current.level - Math.sign(e.deltaY) * 2)
    }
    el.addEventListener('wheel',wheel,{passive:false})
    return () => el.removeEventListener('wheel',wheel)
  }, [])
  const range = <input ref={slider} type="range" min="0" max="100" step="1" value={level}
    disabled={!value} aria-label="Громкость" aria-orientation={vertical ? 'vertical' : 'horizontal'}
    aria-valuetext={value?.muted ? 'Звук выключен' : level + '%'} onChange={e => set(e.target.valueAsNumber)}/>
  const muteKey = <button type="button" className="volume-mute" onClick={mute} disabled={!value}
    aria-label={value?.muted ? 'Включить звук' : 'Выключить звук'} aria-pressed={!!value?.muted}>
    {simple && !silent ? <Quiet/> : <Icon/>}
  </button>
  return <div ref={root} className={'volume-control vol-' + mode} title={title}
    style={{'--level':level+'%'} as CSSProperties} data-muted={!!value?.muted}>
    {simple ? <>{muteKey}{range}<Volume2 aria-hidden="true" className="volume-max"/></> : <>
      <button ref={trigger} type="button" className="volume-button" aria-label="Регулятор громкости"
        aria-expanded={open} onClick={() => expand(!open)}><Icon/></button>
      {open && <div className="volume-pop" role="group" aria-label="Громкость">
        {value ? <>
          {vertical ? <Icon aria-hidden="true"/> : muteKey}
          {range}<span>{level}%</span>
        </> : <span>Громкость недоступна</span>}
      </div>}
    </>}
  </div>
}
