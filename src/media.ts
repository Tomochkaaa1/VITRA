import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { android, invoke } from './playerPlatform'
import { native, report } from './model'
import { useArtwork } from './artwork'
import type { Song } from './lyrics'

export type Action = 'toggle' | 'previous' | 'next' | 'seek' | 'shuffle' | 'repeat'
export type Media = Song & {
  source: string; position: number; playing: boolean; rate: number; shuffle: boolean
  repeat: number; can: Record<Action, boolean>
}
type Snapshot = Media & { stamp: number }
const demo: Media = {
  source: 'Пример без звука', title: 'На краю лета', artist: 'VITRA', album: '',
  duration: 96, position: 34.2, playing: true, rate: 1, shuffle: false, repeat: 0,
  can: { seek: true, toggle: true, previous: false, next: false, shuffle: false, repeat: false },
}

export const sampleLyrics = [
  'В окнах гаснет свет', 'Поезд уходит к морю', 'И на ладони билет', 'Сложенный вдвое',
  'Маяк зажёгся вдали', 'Ветер играет с волною', 'Мы до обрыва дошли', 'И замерли над водою',
  'На краю лета', 'Солнце касается волн', 'Пока ты стоишь рядом', 'Я помню дорогу домой',
  'На краю лета', 'В медленном танце теней', 'Мне хватит минуты света', 'Чтобы запомнить весь день',
  'Первый фонарь за спиной', 'На горизонте лодка', 'Мы заберём с собой', 'Следы на старой плёнке',
  'На краю лета', 'Солнце касается волн', 'Пока ты стоишь рядом', 'Я помню дорогу домой',
].map((s, i) => '[' + Math.floor(i / 15) + ':' + String(i * 4 % 60).padStart(2, '0') + '.00]' + s).join('\n')

export function appName(source: string) {
  if (android && source.includes('|')) return source.slice(source.indexOf('|') + 1)
  if (/spotify/i.test(source)) return 'Spotify'
  if (/(yandex|яндекс).*(music|музыка)|music.*yandex/i.test(source)) return 'Яндекс Музыка'
  if (/applemusic/i.test(source)) return 'Apple Music'
  if (/chrome/i.test(source)) return 'Chrome'
  if (/firefox/i.test(source)) return 'Firefox'
  if (/msedge/i.test(source)) return 'Microsoft Edge'
  if (/zunemusic/i.test(source)) return 'Медиаплеер'
  return source.split(/[\\/]/).at(-1)!.split(/[!_]/)[0].replace(/\.exe$/i, '') || 'Windows'
}

export function openPlayer() {
  if (native) void invoke('open_player').catch(report)
  else window.dispatchEvent(new Event('show-player'))
}
function position(s: Snapshot) {
  const pos = s.position + (s.playing ? (performance.now() - s.stamp) * s.rate / 1000 : 0)
  return Math.min(s.duration, Math.max(0, pos))
}

// Only the seek bar and the lyrics subscribe to playback ticks. Menus, artwork,
// glass and the metadata/duet hooks don't need to render at the clock rate.
function playbackClock() {
  let time = 0
  const listeners = new Set<() => void>()
  return {
    read: () => time,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    set(next: number) {
      if (time === next) return
      time = next
      listeners.forEach(listener => listener())
    },
  }
}

export function usePlaybackTime({clock, reducedMotion, media}: Playback) {
  // Limit only the moving slider. Keep the original precision for lyrics,
  // paused positions, keyboard seeks and the duet editor.
  return useSyncExternalStore(clock.subscribe, () => reducedMotion && media?.playing
    ? Math.floor(clock.read() * 4) / 4 : clock.read())
}

export function useMedia(full: boolean, example = false, inert = false, onlineArt = false, runClock = true, reducedMotion = false) {
  const fake = example || (!native && !android)
  // An outstanding first read should not flash the idle screen over a loaded track.
  const [snapshot, setMedia] = useState<Snapshot | null>()
  const media = snapshot ?? null
  const [error, setError] = useState(false)
  const [clock] = useState(playbackClock)
  const refresh = useRef<() => Promise<void>>(async () => {})
  const busy = useRef<Action | null>(null)
  const identity = media ? JSON.stringify([media.source, media.artist, media.title, media.album, media.trackId, media.isrc, media.artists, media.albumArtist]) : ''
  useEffect(() => {
    let alive = true, timer = 0, serial = 0
    setError(false)
    setMedia(undefined)
    if (fake) {
      setMedia({ ...demo, playing: !inert, stamp: performance.now() })
      return
    }
    let errors = 0
    async function read() {
      if (!alive) return
      clearTimeout(timer)
      if (android && document.hidden) return
      const ticket = ++serial
      let delay = full ? 850 : 1500
      try {
        const next = await invoke<Media | null>('media_state')
        if (!alive || ticket !== serial || busy.current === 'seek') return
        // A media app may keep an empty session open between songs.
        const track = next?.title?.trim() ? { ...next, stamp: performance.now() } : null
        setMedia(track)
        setError(false)
        errors = 0
        if (!track && !full) delay = 2000
      } catch {
        if (alive && ticket === serial && ++errors >= 2) {
          setMedia(null)
          setError(true)
          delay = 3000
        }
      } finally {
        if (alive && ticket === serial) timer = window.setTimeout(read, delay)
      }
    }
    refresh.current = read
    void read()
    window.addEventListener('focus', read)
    if (android) document.addEventListener('visibilitychange', read)
    return () => {
      alive = false
      clearTimeout(timer)
      window.removeEventListener('focus', read)
      document.removeEventListener('visibilitychange', read)
      refresh.current = async () => {}
    }
  }, [fake, full, inert])

  const artwork = useArtwork(media, identity, fake, full && onlineArt)

  useEffect(() => {
    if (!media) { clock.set(0); return }
    const tick = () => {
      const t = position(media)
      clock.set(t)
      if (fake && t >= media.duration && media.playing)
        setMedia({ ...media, stamp: performance.now(), position: 0 })
    }
    let timer = 0
    const sync = () => {
      clearInterval(timer)
      if (android && document.hidden) return
      tick()
      if (media.playing && media.duration && !inert && runClock) {
        timer = window.setInterval(tick, full ? 90 : 400)
      }
    }
    sync()
    if (android) document.addEventListener('visibilitychange', sync)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [clock, media, fake, full, inert, runClock])

  async function act(action: Action, at?: number) {
    if (!media?.can[action] || busy.current) return
    const next = action === 'seek' ? Math.min(media.duration, Math.max(0, at ?? 0)) : position(media)
    if (fake) {
      setMedia({ ...media, position: next, stamp: performance.now(), playing: action === 'toggle' ? !media.playing : media.playing })
      return
    }
    busy.current = action
    if (action === 'seek') {
      // Rebase the local clock so its next tick can't undo the preview while Windows responds.
      setMedia({ ...media, position: next, stamp: performance.now() })
      clock.set(next)
    }
    try {
      await invoke('media_action', { action, source: media.source, at: action === 'seek' ? next : at })
      window.setTimeout(() => refresh.current(), 150)
    } catch {
      if (action === 'seek') {
        setMedia(media)
        refresh.current()
      }
      report(android ? 'Команда недоступна. Проверьте музыкальное приложение.' :
        'Приложение не выполнило команду. Проверьте активный плеер Windows.')
    } finally { busy.current = null }
  }
  return { media, pending:snapshot === undefined, ...artwork, error, clock, reducedMotion, act, identity, fake,
    refresh: () => refresh.current() }
}
export type Playback = ReturnType<typeof useMedia>
