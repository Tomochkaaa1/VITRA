import { invoke, isTauri } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { useEffect, useMemo, useState } from 'react'
import type { LyricsPriority } from './lyrics'
import type { TranslationLanguage } from './translations'

export const native = isTauri()
export const ids = ['clock', 'memory', 'network', 'notes', 'music'] as const
export type Id = (typeof ids)[number]
export const names = { clock: 'Часы', memory: 'Память', network: 'Интернет', notes: 'Заметки', music: 'Плеер' }
export const styles = ['Liquid', 'Prism', 'Stretch', 'Minimal', 'Flip', 'Analog', 'Editorial'] as const
export type Face = (typeof styles)[number]
export type Box = { x: number; y: number; w: number; h: number }
export const defaultPlayerGlass = { transparency: 44, blur: 24, intensity: 78 }
export const defaultPlayerIsland = { matte: 78, transparency: 58, rim: 42 }
export type MusicStep = 'welcome' | 'service' | 'listen' | 'lyrics' | 'style' | 'ready' | 'done'
export type Widget = Box & {
  monitor: string
  centerX: boolean
  digitHeight: number
  prismHeight: number
  otherHeight: number
  prismBlur: number
  prismRim: number
  prismTransparency: number
  enabled: boolean
  panel: boolean
  transparency: number
  blur: number
  glass: number
  font: string
  color: string
  face: Face
  date: boolean
  seconds: boolean
  format24: boolean
  file: string
  graph: boolean
  onlineLyrics?: boolean
  streamingService?: string | null
  onboarding?: MusicStep
  lyricsPriority?: LyricsPriority | null
  lyricsTranslation?: TranslationLanguage
  duetMode?: 'auto' | 'off'
  duetSwap?: boolean
  duetNames?: boolean
  duetCommunity?: boolean
  onlineArt?: boolean
  playerGlass?: typeof defaultPlayerGlass
  playerIsland?: typeof defaultPlayerIsland
  volumeStyle?: 'simple' | 'compact'
  reducedMotion?: boolean
}
export type Display = {
  id: string; number: number; scale: number
  x: number; y: number; width: number; height: number
  left: number; top: number; right: number; bottom: number
}
export type Config = Record<Id, Widget> & { locked: boolean; wall: number; displays: Display[] }
const systemFonts = ['Segoe UI', 'Arial', 'Georgia', 'Consolas']
const fonts = ['Manrope', ...systemFonts]
const playerFonts = ['Rubik', 'Manrope Variable', ...systemFonts]
export const fontsFor = (id: Id) => id === 'music' ? playerFonts : fonts
export function playerFont(font: string) {
  const fallback = 'Rubik, "Segoe UI", sans-serif'
  return font && font !== 'Rubik' ? `${JSON.stringify(font)}, ${fallback}` : fallback
}
export const defaults = (id: Id): Widget => ({
  monitor: '',
  centerX: false,
  digitHeight: 95,
  prismHeight: 0,
  otherHeight: 0,
  prismBlur: 4,
  prismRim: 81,
  prismTransparency: 68,
  enabled: id === 'clock',
  panel: true,
  transparency: 72,
  blur: 14,
  glass: 80,
  font: fontsFor(id)[0],
  color: '#ffffff',
  face: 'Liquid',
  date: true,
  seconds: false,
  format24: true,
  file: 'Заметки.md',
  graph: true,
  ...{
    clock: { x: 80, y: 70, w: 420, h: 210 },
    memory: { x: 80, y: 306, w: 300, h: 164 },
    network: { x: 80, y: 490, w: 300, h: 164 },
    notes: { x: 530, y: 70, w: 300, h: 260 },
    music: { x: 26, y: 456, w: 364, h: 148, enabled: native, transparency: 40, blur: 22, glass: 78,
      onlineLyrics: false, lyricsPriority: null, lyricsTranslation: 'off' as const, streamingService: null,
      duetMode:'auto' as const, duetSwap:false, duetNames:false, duetCommunity:false,
      onlineArt: false, playerGlass: defaultPlayerGlass, playerIsland: defaultPlayerIsland,
      volumeStyle: 'simple' as const, onboarding: 'welcome' as const },
  }[id],
})
export const initial: Omit<Config, 'displays'> = {
  locked: false,
  wall: 0,
  clock: defaults('clock'),
  memory: defaults('memory'),
  network: defaults('network'),
  notes: defaults('notes'),
  music: defaults('music'),
}
export const noteEditor = native && location.hash === '#note-editor'
export const widgetId = noteEditor ? 'notes' : ids.find((i) => location.hash === '#' + i)
const previewDisplay: Display = {
  id: 'preview', number: 1, scale: 1, x: 0, y: 0, width: screen.width, height: screen.height,
  left: 0, top: 0, right: screen.availWidth, bottom: screen.availHeight,
}
export function displayFor(displays: Display[], monitor: string) {
  return displays.find((d) => d.id === monitor) ?? displays[0]
}
export function bounds(d: Display) {
  return {
    width: Math.round((d.right - d.left) / d.scale),
    height: Math.round((d.bottom - d.top) / d.scale),
  }
}
export function fit(b: Box & { centerX?: boolean }, d: Display) {
  const size = bounds(d)
  const w = Math.min(size.width, Math.max(164, Math.round(b.w)))
  const h = Math.min(size.height, Math.max(94, Math.round(b.h)))
  const x = b.centerX ? (d.width / d.scale - w) / 2 : b.x
  return {
    w, h,
    x: Math.round(Math.max(d.left / d.scale, Math.min(d.right / d.scale - w, x))),
    y: Math.round(Math.max(d.top / d.scale, Math.min(d.bottom / d.scale - h, b.y))),
  }
}
export function chooseFace(p: Widget, face: Face, locked: boolean): Partial<Widget> {
  if (locked || face === p.face) return { face }
  if (face === 'Prism') return { face, otherHeight: p.h, h: p.prismHeight || Math.round(p.w * 1.005) }
  if (p.face === 'Prism') return { face, prismHeight: p.h, h: p.otherHeight || Math.round(p.w / 2) }
  return { face }
}
export const report = (error: unknown) =>
  window.dispatchEvent(new CustomEvent('failure', { detail: String(error) }))
export async function connect() {
  const config: Config = native
    ? await invoke<Config>('load', { defaults: initial })
    : JSON.parse(localStorage.getItem('vitra') || 'null') || structuredClone(initial)
  if (!config.displays?.length) config.displays = [previewDisplay]
  for (const id of ids) config[id] = { ...defaults(id), ...config[id] }
  // Old versions saved "Manrope" even when no font was chosen. An explicit
  // selection now uses the bundled family's full name, "Manrope Variable".
  if (!config.music.font || config.music.font === 'Manrope') config.music.font = playerFonts[0]
  return config
}
export type Patch = { id: Id | 'general'; changes: Partial<Widget> & { locked?: boolean; wall?: number } }
function merge(c: Config, p: Patch) {
  return p.id === 'general' ? { ...c, ...p.changes } : { ...c, [p.id]: { ...c[p.id], ...p.changes } }
}
let pending = Promise.resolve()
let queued: Patch | undefined
let timer = 0
function flush() {
  clearTimeout(timer)
  const patch = queued
  queued = undefined
  if (patch)
    pending = pending
      .then(() => invoke<void>('change', patch))
      .catch(async (e) => {
        report(e)
        window.dispatchEvent(new CustomEvent('resync', { detail: await connect() }))
      })
  return pending
}
export function useConfig(start: Config) {
  const [saved, set] = useState(start)
  // Fit a temporary view without discarding positions on disconnected monitors.
  const config = useMemo(() => {
    const view = { ...saved }
    for (const id of ids) {
      const p = saved[id]
      view[id] = { ...p, ...fit(p, displayFor(saved.displays, p.monitor)) }
    }
    return view
  }, [saved])
  useEffect(() => {
    if (!native) return
    const off = listen<Patch>('patch', (e) => set((c) => merge(c, e.payload)))
    const screens = listen<Display[]>('displays-changed', ({ payload }) => set((c) => ({ ...c, displays: payload })))
    const err = listen<string>('failure', (e) => report(e.payload))
    const sync = (e: Event) => set((e as CustomEvent<Config>).detail)
    window.addEventListener('resync', sync)
    return () => {
      void off.then((f) => f())
      void screens.then((f) => f())
      void err.then((f) => f())
      window.removeEventListener('resync', sync)
    }
  }, [])
  useEffect(() => {
    if (!native) {
      const { displays, ...settings } = saved
      localStorage.setItem('vitra', JSON.stringify(settings))
    }
  }, [saved])
  function update(id: Patch['id'], changes: Patch['changes']) {
    if (id !== 'general' && ['x', 'y', 'w', 'h', 'centerX', 'monitor'].some((key) => key in changes)) {
      const next = { ...config[id], ...changes }
      const display = displayFor(config.displays, next.monitor)
      changes = { ...changes, monitor: display.id, ...fit(next, display) }
    }
    const patch = { id, changes }
    set((c) => merge(c, patch))
    if (!native) return
    // Merge consecutive slider and pointer updates before touching the disk.
    if (queued && queued.id !== id) void flush()
    if (queued) queued = { id, changes: { ...queued.changes, ...changes } }
    else {
      queued = patch
      timer = window.setTimeout(flush, 48)
    }
    if ('enabled' in changes || 'centerX' in changes || id === 'general' || widgetId) void flush()
  }
  return { config, update }
}
export type Update = ReturnType<typeof useConfig>['update']
export const afterSave = flush
export function useNow(seconds: boolean) {
  const [now, set] = useState(() => new Date())
  useEffect(() => {
    let timer: number
    const step = seconds ? 1000 : 60000
    function tick() {
      set(new Date())
      timer = window.setTimeout(tick, step - (Date.now() % step) + 12)
    }
    tick()
    return () => clearTimeout(timer)
  }, [seconds])
  return now
}
export async function readNote(file: string) {
  return native ? invoke<string>('read_note', { file }) : (localStorage.getItem('md:' + file) ?? '')
}
export function useNote(file: string) {
  const [value, set] = useState('')
  useEffect(() => {
    let alive = true
    const read = () =>
      readNote(file)
        .then((v) => {
          if (alive) set(v)
        })
        .catch((e) => {
          if (alive) set(String(e))
        })
    void read()
    const timer = setInterval(read, 3000)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [file])
  return value
}
