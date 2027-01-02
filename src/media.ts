import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { android, invoke } from './playerPlatform'
import { native, report } from './model'
import { useArtwork, usePlaylistArt } from './artwork'
import type { Song } from './lyrics'
import {trustedSpotifySong, type SpotifyCatalogTrack} from './catalogIdentity'

export type Action = 'toggle' | 'previous' | 'next' | 'seek' | 'shuffle' | 'repeat'
export type PlaylistTrack = {
  title: string; artist: string; duration?: number; trackId?: string; album?: string
  queueId?: string; hasIcon?: boolean; selectable?: boolean; image?: string
}
export type Media = Song & {
  source: string; position: number; playing: boolean; rate: number; shuffle: boolean
  activeQueueId?: string
  repeat: number; can: Record<Action, boolean>
  queue?: { current?: PlaylistTrack & SpotifyCatalogTrack; previous: (PlaylistTrack | null)[]; next: (PlaylistTrack | null)[] } | null
}
type Snapshot = Media & { stamp: number; history?: PlaylistTrack[]; forward?: PlaylistTrack[] }
const samples = ['Первый фонарь','У причала','На краю лета','Вечерний поезд','Свет в окнах','Домой']
  .map(title => ({title,artist:'VITRA',duration:96}))
const demo: Media = {
  source: 'Пример без звука', title: samples[2].title, artist: 'VITRA', album: '',
  duration: 96, position: 34.2, playing: true, rate: 1, shuffle: false, repeat: 0,
  can: { seek: true, toggle: true, previous: false, next: false, shuffle: false, repeat: false },
}

function sampleTrack(index: number, playing: boolean, position = 0): Snapshot {
  const previous = samples.slice(0,index), next = samples.slice(index+1)
  return {...demo, ...samples[index], playing, position, stamp:performance.now(),
    can:{...demo.can, previous:!!previous.length, next:!!next.length}, queue:{previous,next}}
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

function sameTrack(a: PlaylistTrack | undefined, b: PlaylistTrack) {
  return a?.title === b.title && a.artist === b.artist && (!a.trackId || !b.trackId || a.trackId === b.trackId)
}

function matchesEntry(entry:PlaylistTrack, now:Media) {
  if (entry.queueId && now.activeQueueId) return entry.queueId === now.activeQueueId
  if (entry.title && entry.title.trim() !== now.title.trim()) return false
  const artist = entry.artist.trim().toLowerCase()
  const actual = now.artist.trim().toLowerCase()
  return !artist || !actual || artist === actual || actual.split(/[,;&]/).some(name=>name.trim() === artist)
}

// Keep only metadata for tracks heard in this window. A pause or a blank poll
// between songs must not add another entry.
function playbackHistory() {
  let source = '', last: PlaylistTrack | undefined, backUntil = 0
  let history: PlaylistTrack[] = [], forward: PlaylistTrack[] = []
  function observe(track: Media) {
    if (source !== track.source) {
      source = track.source
      last = undefined
      backUntil = 0
      history = []
      forward = []
    }
    const ordered = !track.shuffle && track.repeat !== 1 && track.can.next
    if (last && !sameTrack(last,track)) {
      // Some sources (including Windows GSMTC) only report the current track.
      // Remember the way forward only after a confirmed step back in our own history.
      if (ordered && performance.now() < backUntil && sameTrack(history[0],track)) {
        history = history.slice(1)
        forward = [last, ...forward.slice(0,49)]
      } else {
        history = [last, ...history.slice(0,49)]
        forward = sameTrack(forward[0],track) ? forward.slice(1) : []
      }
      last = undefined
      backUntil = 0
    }
    if (!ordered) forward = []
    if (track.playing) {
      const {title,artist,duration,trackId,album} = track
      last = {title,artist,duration,trackId,album}
    }
    return {history,forward}
  }
  return {observe, action: (action?: Action) => { backUntil = action === 'previous' ? performance.now()+3000 : 0 }}
}

// Spotify's reply can trail Windows by one poll. Shift only a fresh, unambiguous queue.
function shiftedQueue(last:Snapshot, now:Media) {
  if (!last.queue || last.source !== now.source || performance.now()-last.stamp > 3000 ||
      last.shuffle !== now.shuffle || last.repeat !== now.repeat) return
  const {title,artist,duration} = last
  const tracks = [...last.queue.previous,{title,artist,duration},...last.queue.next]
  const matches = (entry:PlaylistTrack | null) => !!entry && matchesEntry(entry,now)
  const i = tracks.findIndex(matches)
  if (i < 0 || tracks.slice(i+1).some(matches)) return
  return {previous:tracks.slice(Math.max(0,i-8),i),next:tracks.slice(i+1,i+9)}
}

export function useMedia(full: boolean, example = false, inert = false, onlineArt = false, runClock = true, reducedMotion = false, preload = false) {
  const fake = example || (!native && !android)
  // An outstanding first read should not flash the idle screen over a loaded track.
  const [snapshot, setMedia] = useState<Snapshot | null>()
  const media = snapshot ?? null
  const [error, setError] = useState(false)
  const [clock] = useState(playbackClock)
  const refresh = useRef<() => Promise<Media | null | undefined>>(async () => undefined)
  const busy = useRef<Action | 'playlist' | null>(null)
  const [switching, setSwitching] = useState(false)
  const [recent] = useState(playbackHistory)
  const includeQueue = useRef(false)
  useEffect(() => {
    includeQueue.current = preload
    if (includeQueue.current) void refresh.current()
  }, [preload])
  const identity = media ? JSON.stringify([media.source, media.artist, media.title, media.album, media.trackId, media.isrc, media.artists, media.albumArtist]) : ''
  const catalog=media && !android ? trustedSpotifySong(media,media.queue?.current) : null
  const catalogIdentity=catalog ? JSON.stringify([catalog.source,catalog.trackId,catalog.artist,catalog.artists,catalog.album,catalog.isrc,catalog.duration]) : ''
  useEffect(() => {
    let alive = true, timer = 0, serial = 0
    setError(false)
    setMedia(undefined)
    if (fake) {
      setMedia(full && !inert ? sampleTrack(2,true,demo.position) : { ...demo, playing: !inert, stamp: performance.now() })
      return
    }
    let errors = 0
    let spotify: Snapshot | undefined
    let requested: Media | undefined
    async function read() {
      if (!alive) return
      clearTimeout(timer)
      if (android && document.hidden) return
      const ticket = ++serial
      let delay = full ? 850 : 1500
      try {
        const next = await invoke<Omit<Snapshot,'stamp'> | null>('media_state', includeQueue.current ? {queue:true} : {})
        if (!alive || ticket !== serial || busy.current === 'seek') return
        // A media app may keep an empty session open between songs.
        const track = next?.title?.trim() ? next : null
        if (includeQueue.current && !android && track && /spotify/i.test(track.source)) {
          if (track.queue) spotify = {...track,stamp:performance.now()}
          else {
            if (!sameTrack(requested,track)) delay = 100
            if (spotify) track.queue = shiftedQueue(spotify,track) ?? null
          }
          requested = track
        } else if (track) spotify = requested = undefined
        const lists = full && track && !track.history ? recent.observe(track) : undefined
        if (track || busy.current !== 'playlist') setMedia(track ? { ...track, ...lists, stamp:performance.now() } : null)
        setError(false)
        errors = 0
        if (!track && !full) delay = 2000
        return track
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
      refresh.current = async () => undefined
    }
  }, [fake, full, inert, recent])

  const artwork = useArtwork(media, fake, full && onlineArt)
  const nearby = media && preload ? Array.from({length:8},(_,i) => [
    media.queue?.previous.at(-1-i) ?? media.history?.[i],
    (media.queue?.next ?? media.forward)?.[i] ?? undefined,
  ]) : []
  const mini = usePlaylistArt(preload && !fake ? media?.source : undefined,nearby.flat(),onlineArt)

  useEffect(() => {
    if (!media) { clock.set(0); return }
    const tick = () => {
      const t = position(media)
      clock.set(t)
      if (fake && t >= media.duration && media.playing)
        setMedia(media.queue ? sampleTrack((media.queue.previous.length+1) % samples.length,true) :
          { ...media, stamp: performance.now(), position: 0 })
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
      if (media.queue && (action === 'previous' || action === 'next')) {
        setMedia(sampleTrack(media.queue.previous.length + (action === 'next' ? 1 : -1),media.playing))
        return
      }
      setMedia({ ...media, position: next, stamp: performance.now(), playing: action === 'toggle' ? !media.playing : media.playing })
      return
    }
    busy.current = action
    recent.action(action)
    if (action === 'seek') {
      // Rebase the local clock so its next tick can't undo the preview while Windows responds.
      setMedia({ ...media, position: next, stamp: performance.now() })
      clock.set(next)
    }
    try {
      await invoke('media_action', { action, source: media.source, at: action === 'seek' ? next : at })
      window.setTimeout(() => refresh.current(), 150)
    } catch {
      recent.action()
      if (action === 'seek') {
        setMedia(media)
        refresh.current()
      }
      report(android ? 'Команда недоступна. Проверьте музыкальное приложение.' :
        'Приложение не выполнило команду. Проверьте активный плеер Windows.')
    } finally { busy.current = null }
  }
  function canSelect(offset: number, track?: PlaylistTrack) {
    if (!media) return false
    if (!offset) return media.can.toggle
    if (!track && media.queue) return false
    if (android && track?.selectable && track.queueId) return true
    return (fake || Math.abs(offset) <= 2) && media.can[offset < 0 ? 'previous' : 'next']
  }

  async function selectTrack(offset: number, track?: PlaylistTrack, between?: PlaylistTrack) {
    if (!media || busy.current || !canSelect(offset,track)) return
    if (!offset) return act('toggle')
    if (fake) {
      const index = (media.queue?.previous.length ?? 0) + offset
      if (samples[index]) setMedia(sampleTrack(index,true))
      return
    }
    const read = refresh.current
    const source = media.source
    const direct = android && track?.selectable && track.queueId
    const action = offset < 0 ? 'previous' : 'next'
    busy.current = 'playlist'
    setSwitching(true)
    try {
      let from: Media = media
      // GSMTC has no queue ID. Never issue two blind skips, especially when
      // Previous restarts the current song or the active session changes.
      for (let steps = direct ? 1 : Math.abs(offset); steps > 0; steps--) {
        if (read !== refresh.current) return
        if (!direct && !from.can[action]) throw Error()
        const send = async () => {
          recent.action(action)
          await invoke('media_action', {source, action:direct ? 'queue' : action,
            expected:{title:from.title,artist:from.artist},
            ...(direct && {queueId:direct,title:track?.title,artist:track?.artist})})
        }
        await send()
        let changed: Media | undefined, retried = false
        for (let poll = 0; poll < 14; poll++) {
          await new Promise(resolve => setTimeout(resolve,150))
          if (read !== refresh.current) return
          const now = await read()
          if (!now) continue
          if (now.source !== source) throw Error()
          if (direct && now.activeQueueId ? now.activeQueueId === direct : !sameTrack(from,now)) {
            changed = now
            break
          }
          if (!direct && action === 'previous' && !retried && poll >= 2 &&
              from.position > 3 && now.position < 2 && now.can.previous) {
            retried = true
            await send()
          }
        }
        if (!changed) throw Error()
        if (steps > 1 && track?.title && matchesEntry(track,changed) && (!between || !matchesEntry(between,changed))) break
        const expected = steps === 1 ? track : between
        if (expected && !matchesEntry(expected,changed)) throw Error()
        from = changed
      }
    } catch {
      recent.action()
      if (read === refresh.current) {
        void read()
        report('Не удалось перейти к выбранному треку. Проверьте очередь в музыкальном приложении.')
      }
    } finally {
      busy.current = null
      setSwitching(false)
    }
  }
  return { media, catalog, catalogIdentity, pending:snapshot === undefined, ...artwork, error, clock, reducedMotion, act, identity, fake,
    canSelect, selectTrack, switching, mini, nearby,
    refresh: () => refresh.current() }
}
export type Playback = ReturnType<typeof useMedia>
