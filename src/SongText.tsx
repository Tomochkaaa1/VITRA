import { Fragment, useState, useEffect, useMemo, useRef, useLayoutEffect, useSyncExternalStore, memo } from 'react'
import { FileUp, RotateCcw, Music2, ArrowDownToLine, LoaderCircle, Search } from 'lucide-react'
import { LiquidGlass } from './LiquidGlass'
import { artistCredits, fetchLyrics, lineAt, parseLyrics, type LyricsPriority, type Sheet, type RecordingInfo, type Part } from './lyrics'
import { labelNames } from './vocalMetadata'
import type { Layout, Voice } from './duet'
import { translateLyrics, type TranslationLanguage, type Translations } from './translations'
import { sampleLyrics, type Playback } from './media'
import { report } from './model'
import { prefersReducedMotion } from './playerPlatform'

const read = (key: string) => {
  try { return localStorage.getItem(key) || '' } catch { return '' }
}
function remember(key: string, value: string) {
  try {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
  } catch { report('Недостаточно места для сохранения текста') }
}

type Status = 'off' | 'loading' | 'none' | 'ready' | 'instrumental' | 'error'
export type Choice = {text: string; source: 'LRCLIB' | 'lyrics.ovh'; title: string; artist: string; recording?: RecordingInfo}
type Entry = Pick<Choice, 'text' | 'source' | 'recording'> & Partial<Pick<Choice, 'title' | 'artist'>> & {
  picked?: boolean; priority?: LyricsPriority; checkedAt?: number; searchVersion?: number; duration?: number
}
type State = {key: string; status: Status; msg?: string; local?: boolean} & Partial<Entry>

function cachedEntry(raw: string): Entry | null {
  if (!raw.startsWith('{')) return null
  try {
    const data = JSON.parse(raw)
    if (typeof data.text !== 'string' || !data.text || !['lyrics.ovh','LRCLIB'].includes(data.source)) return null
    return {text:data.text, source:data.source, picked:data.picked === true, title:data.title, artist:data.artist,
      priority:data.priority, checkedAt:data.checkedAt, recording:data.recording,
      searchVersion:data.searchVersion, duration:data.duration}
  } catch { return null }
}
function cache(key: string, entry: Entry) {
  // Keep the 30 latest online results. Imported files use separate keys.
  try {
    const recent: string[] = JSON.parse(read('lrclib-recent') || '[]')
    const keys = [key, ...recent.filter(k => k !== key)]
    for (const old of keys.slice(30)) localStorage.removeItem('lrclib:' + old)
    localStorage.setItem('lrclib:' + key, JSON.stringify(entry))
    localStorage.setItem('lrclib-recent', JSON.stringify(keys.slice(0,30)))
  } catch { /* Can still show the chosen recording for this session. */ }
}
export function useLyrics(player: Playback, lookup: 'off' | 'cached' | 'online', priority: LyricsPriority) {
  const { media, fake, catalog, catalogIdentity } = player
  const song=catalog || media
  const title = song?.title?.trim() || '', artist = song?.artist?.trim() || ''
  const album = song?.album || '', duration = Math.round(song?.duration || 0)
  const source = song?.source
  // Keep the user's imported file and offset at their existing key. Auto
  // catalogue lookups get an exact track identity so a corrected Spotify
  // duration cannot reuse a previous incorrect timed-lyrics result.
  const key = 'song:' + JSON.stringify([media?.artist?.trim() || '',media?.title?.trim() || '',media?.album || ''])
  const onlineKey = catalogIdentity ? 'spotify-catalog:' + catalogIdentity : key
  const [revision, retry] = useState(0)
  const [state, set] = useState<State>({key:'', status:'off'})
  const [choice, choose] = useState<(Choice & {key:string}) | null>(null)
  const [offset, setOffset] = useState(0)
  const current = useRef(onlineKey)
  current.current = onlineKey
  useEffect(() => { setOffset(Number(read('offset:' + key)) || 0) }, [key])
  useEffect(() => { choose(previous => previous?.key === onlineKey ? previous : null) }, [onlineKey])
  useEffect(() => {
    if (!title) { set({key:onlineKey, status:'off'}); return }
    if (fake) { set({key:onlineKey, text:sampleLyrics, status:'ready'}); return }
    const local = read(key)
    if (local) { set({key:onlineKey, text:local, status:'ready', local:true}); return }
    if (choice?.key === onlineKey) { set({...choice, picked:true, status:'ready'}); return }
    const stored = read('lrclib:' + onlineKey)
    const prior = cachedEntry(stored)
    const compatible=(entry:Entry|null)=>entry && (!entry.recording?.isrc || !song?.isrc || entry.recording.isrc===song.isrc) &&
      (!entry.recording?.trackId || !song?.trackId || entry.recording.trackId===song.trackId)
    const entry = compatible(prior) && (prior!.picked || !prior!.duration || !duration || Math.abs(prior!.duration-duration)<=3) ? prior : null
    // Explicit user selections survive the metadata upgrade, never silently
    // promote an old automatic lookup from the flat Windows cache.
    const oldPick=onlineKey!==key ? cachedEntry(read('lrclib:'+key)) : null
    const picked=entry?.picked ? entry : oldPick?.picked && compatible(oldPick) ? oldPick : null
    if (picked) { set({...picked, key:onlineKey, status:'ready'}); return }
    if (lookup === 'off') { set({key:onlineKey, status:'off'}); return }
    // Recheck older caches and new preferences without blanking the previous text.
    const legacy = entry?.text || (stored && !stored.startsWith('{') ? stored : '')
    const restore = () => set({key:onlineKey, text:legacy, source:'LRCLIB', recording:entry?.recording, status:'ready'})
    if (legacy) {
      restore()
      if (lookup === 'cached') return
      if (entry?.recording && entry.searchVersion === 2 && entry.priority === priority &&
          Math.abs((entry.duration || 0)-duration)<=3 && Date.now() - (entry.checkedAt || 0) < 7 * 86400000) return
    } else if (lookup === 'cached') { set({key:onlineKey, status:'off'}); return }
    else set({key:onlineKey, status:'loading'})
    let alive = true
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 11500)
    const start = setTimeout(async () => {
      try {
        const { text, instrumental, recording } = await fetchLyrics({title, artist, album, duration,source,artists:song?.artists,albumArtist:song?.albumArtist,trackId:song?.trackId,isrc:song?.isrc}, controller.signal, priority)
        if (!alive) return
        if (text) {
          if (recording && song?.trackId) recording.trackId=song.trackId
          if (recording && song?.isrc) recording.isrc=song.isrc
          if (text.length > 200000 || !parseLyrics(text).lines.length) throw Error()
          if (legacy && parseLyrics(legacy).timed && !parseLyrics(text).timed) return
          set({key:onlineKey, status:'ready', text, recording, source:'LRCLIB'})
          cache(onlineKey, {text, recording, source:'LRCLIB', priority, checkedAt:Date.now(), searchVersion:2,duration})
        } else if (legacy) restore()
        else set({key:onlineKey, status:instrumental ? 'instrumental' : 'none'})
      } catch (e) {
        if (!alive) return
        if (legacy) restore()
        else set({key:onlineKey, status:'error', msg:e instanceof Error && e.message.includes('LRCLIB')
          ? e.message : 'Не удалось подключиться к LRCLIB'})
      } finally { clearTimeout(timeout) }
    }, 420)
    return () => { alive = false; clearTimeout(start); clearTimeout(timeout); controller.abort() }
  }, [key, onlineKey, title, artist, album, duration, source, lookup, revision, fake, choice, priority, player.identity])
  const data = state.key === onlineKey ? state : {key:onlineKey, status:'loading' as const}
  const linesOnly = priority === 'lines' && !data.local && !data.picked
  const sheet = useMemo(() => {
    const credits = labelNames({artist,title,album,artists:song?.artists,albumArtist:song?.albumArtist})
    if (data.recording) credits.push(...artistCredits(data.recording),...data.recording.guests || [])
    const parsed = parseLyrics(data.text ?? '',credits)
    if (linesOnly) for (const line of parsed.lines) {
      line.words = undefined
      line.parts?.forEach(part=>{ part.words = undefined })
    }
    return parsed
  }, [data.text, data.recording, artist, title, linesOnly, player.identity,catalogIdentity])
  async function importFile(file?: File) {
    if (!file) return
    try {
      if (file.size > 256000 || !/\.(lrc|txt)$/i.test(file.name)) throw Error()
      const text = await file.text()
      if (text.includes('\0') || !parseLyrics(text).lines.length) throw Error()
      if (current.current !== onlineKey) { report('Песня сменилась. Выберите текст ещё раз.'); return }
      remember(key, text)
      retry(n => n+1)
    } catch { report('Выберите непустой LRC или TXT в UTF-8 до 250 КБ') }
  }
  return { ...data, key, sheet, offset, importFile,
    pick(item: Choice) {
      if (current.current !== onlineKey || fake || !title) return
      cache(onlineKey, {...item, picked:true})
      choose({...item, key:onlineKey})
    },
    changeOffset(value: number) {
      const n = Math.round(Math.min(30, Math.max(-30, value))*10)/10
      setOffset(n); remember('offset:' + key, String(n))
    },
    reload() { remember('lrclib:' + onlineKey, ''); if (onlineKey!==key && cachedEntry(read('lrclib:'+key))?.picked) remember('lrclib:'+key,''); choose(null); retry(n => n+1) },
    remove() { remember(key, ''); retry(n => n+1) },
  }
}
type Lyrics = ReturnType<typeof useLyrics>

export function TextPrompt({ lyrics, enable, load, find }: {
  lyrics: Lyrics; enable: () => void; load: () => void; find: () => void
}) {
  const {status, msg} = lyrics
  const title = { off:'Текст песни', loading:'Ищем текст…', instrumental:'Без слов', none:'Текст не найден',
    error:'Текст недоступен', ready:'Текст песни' }[status]
  return <section className="text-prompt" aria-live="polite">
    {status === 'loading' ? <LoaderCircle className="spin"/> : <Music2/>}
    <h2>{title}</h2>
    <p>{msg || (status === 'off' ? 'Для автопоиска VITRA отправит название песни и имя исполнителя в LRCLIB.'
      : status === 'none' ? 'Попробуйте другое название или выберите запись вручную.'
      : status === 'instrumental' ? 'В LRCLIB трек отмечен как инструментальный.' : '')}</p>
    <div>
      {status === 'off' && <LiquidGlass as="trigger" onClick={enable} size="lg">Включить поиск</LiquidGlass>}
      {(status === 'error' || status === 'none') &&
        <LiquidGlass as="trigger" onClick={lyrics.reload} icon={<RotateCcw/>}>Повторить</LiquidGlass>}
      <LiquidGlass as="button" surface="action" className="import-link" aria-haspopup="dialog" onClick={find}><Search/>Найти вручную</LiquidGlass>
      {status !== 'loading' &&
        <LiquidGlass as="button" surface="action" className="import-link" onClick={load}><FileUp/>Открыть файл</LiquidGlass>}
    </div>
  </section>
}

function useTranslations(sheet: Sheet, language: TranslationLanguage, active: number) {
  const [result, set] = useState<{sheet: Sheet; language: TranslationLanguage; lines: Translations}>()
  useEffect(() => {
    if (language === 'off') { set(undefined); return }
    const controller = new AbortController()
    // Only the initial position sets request order. Playback never restarts the work.
    void translateLyrics(sheet, language, active, controller.signal, lines => set({sheet,language,lines}))
      .catch(() => { /* Keep originals and any batches already received. */ })
    return () => controller.abort()
  }, [sheet, language])
  return result?.sheet === sheet && result.language === language ? result.lines : undefined
}

type DuetProps = {layout?: Layout | null; swap: boolean; names: boolean}
type Timing = { clock: Playback['clock']; offset: number }

// Each active part subscribes to its own word index, including simultaneous
// vocals. A word change no longer rebuilds the entire list of lyrics.
function CurrentWords({clock, offset, words, from, to}: Timing & {
  words: NonNullable<Part['words']>; from: number; to: number
}) {
  const position = useSyncExternalStore(clock.subscribe, () => lineAt(words, clock.read() + offset))
  let end = 0
  return <>{words.map((w,j) => {
    const start = end
    end += w.text.length
    if (start >= to || end <= from) return null
    return <span className={j > position ? 'waiting' : j === position ? 'sung singing' : 'sung'} key={j}>
      {w.text.slice(Math.max(0,from-start),to-start)}
    </span>
  })}</>
}

const Lines = memo(function Lines({sheet, active, clock, offset, browsing, canSeek, jump, language, translations, layout, swap, names}: {
  sheet: Sheet; active: number; browsing: boolean; canSeek: boolean; jump: (at: number) => void
  language: TranslationLanguage; translations?: Translations
} & DuetProps & Timing) {
  function translation(text: string) {
    const value = translations?.get(text)
    return value && <span className="line-translation" lang={language}>({value})</span>
  }
  function original(part: Part, current: boolean, from=0, to=part.text.length) {
    if (!part.text) return <span aria-label="Проигрыш" className="interlude">•••</span>
    if (!current || !part.words) return part.text.slice(from,to)
    return <CurrentWords clock={clock} offset={offset} words={part.words} from={from} to={to}/>
  }
  function verse(voice: Voice | null | undefined, simultaneous:boolean, body:React.ReactNode) {
    const side = !voice?.side ? (layout ? 'center' : undefined) : !swap || voice.side==='center' ? voice.side : voice.side==='right' ? 'left' : 'right'
    const name = voice?.name && (names || layout?.multiple) ? voice.name : ''
    return <span className={(simultaneous ? 'simultaneous-line ' : '')+
      (voice?.backing ? 'backing-vocal' : '')} data-voice={side} data-attribution={layout ? voice?.state || 'unknown' : undefined}>
      {name && <span className="vocal-name">{name}</span>}{body}
    </span>
  }
  return <>{sheet.lines.map((l,i) => {
    const current = i === active
    const distance = Math.min(3, Math.abs(i-active))
    const className = 'song-line ' + (current ? 'current' : 'd' + distance)
    const voices = layout?.rows[i]
    const attribution=layout?.attribution[i].state || 'unknown'
    // The parser groups simultaneous LRC lines into a single seekable cue.
    const content = <span className={'line-content'+(voices && l.text ? ' duet-line' : '')}>
      {(l.parts ?? [l]).map((part,j)=>{
        const voice = voices?.[j]
        const echo = voice?.echo
        const reply = echo && !echo.voice.backing
        const body = <>{original(part,current,0,echo?.start)}{!reply && translation(part.text)}</>
        return <Fragment key={j}>
          {l.parts || (voices && part.text) ? verse(voice,!!l.parts || !!echo,body) : body}
          {echo && verse(echo.voice,true,original(part,current,echo.start))}
          {reply && translation(part.text)}
        </Fragment>
      })}
    </span>
    return canSeek && sheet.timed
      ? <button className={className} data-attribution={attribution} key={i} onClick={() => jump(l.at)} aria-current={current || undefined}
          tabIndex={browsing || current || (i === 0 && active === -1) ? 0 : -1}>{content}</button>
      : <div key={i} className={className} aria-current={current || undefined}>{content}</div>
  })}</>
})

export function SongText({ lyrics, player, full, language, layout, swap, names }: {
  lyrics: Lyrics; player: Playback; full: boolean; language: TranslationLanguage
} & DuetProps) {
  const { sheet, offset } = lyrics
  const { media, act, clock } = player
  const viewport = useRef<HTMLDivElement>(null)
  const lastView = useRef(full)
  const [browsing, browse] = useState(false)
  const timer = useRef(0)
  const auto = sheet.timed && !!media?.duration
  const active = useSyncExternalStore(clock.subscribe, () => auto ? lineAt(sheet.lines, clock.read() + offset) : -1)
  const translations = useTranslations(sheet, language, active)
  const lastTranslations = useRef(translations)
  const previous = useRef({layout,names})
  const action = useRef(act)
  action.current = act
  const jump = useMemo(() => (at: number) => {
    browse(false)
    void action.current('seek', at - offset)
  }, [offset])
  function manual() {
    if (!auto) return
    browse(true)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => browse(false), 3500)
  }
  useLayoutEffect(() => {
    if (!auto) viewport.current!.scrollTop = 0
  }, [auto, sheet])
  useLayoutEffect(() => {
    const box = viewport.current!
    const changedView = lastView.current !== full
    lastView.current = full
    const reflow = lastTranslations.current !== translations || previous.current.layout !== layout ||
      previous.current.names !== names
    previous.current = {layout,names}
    lastTranslations.current = translations
    if (!auto || browsing) return
    const center = (smooth: boolean) => {
      const current = box.children[Math.max(0,active)] as HTMLElement
      if (!current) return
      const top = current.offsetTop + current.offsetHeight / 2 - box.clientHeight * (full ? .5 : .46)
      const animate = smooth && !prefersReducedMotion() &&
        Math.abs(box.scrollTop - top) < box.clientHeight * 1.15
      box.scrollTo({top, behavior: animate ? 'smooth' : 'instant'})
    }
    center(!changedView && !reflow)
    const observer = new ResizeObserver(() => {
      if (box.dataset.size !== box.clientWidth + '/' + box.clientHeight) {
        box.dataset.size = box.clientWidth + '/' + box.clientHeight
        center(false)
      }
    })
    observer.observe(box)
    return () => observer.disconnect()
  }, [active, auto, browsing, sheet, full, translations, layout, names])
  useEffect(() => () => clearTimeout(timer.current), [])
  return <section className="song-text" aria-label="Текст песни">
    <div ref={viewport} className={'verse ' + (!auto ? 'plain' : browsing ? 'browsing' : 'tracking')}
      tabIndex={0} onWheel={manual} onTouchMove={manual} onKeyDown={e => {
        if (['ArrowDown','ArrowUp','PageDown','PageUp','Home','End','Tab'].includes(e.key)) manual()
      }}>
      <Lines sheet={sheet} active={active} clock={clock} offset={offset} browsing={browsing} canSeek={!!media?.can.seek} jump={jump}
        language={language} translations={translations} layout={layout} swap={swap} names={names}/>
    </div>
    {browsing && <LiquidGlass as="button" surface="action" className="follow" onClick={() => browse(false)}>
      <ArrowDownToLine size={17}/>К текущей строке</LiquidGlass>}
    {!auto && <LiquidGlass as="small" surface="notice">{sheet.timed ? 'Источник не передаёт позицию трека' : 'Текст без синхронизации'}</LiquidGlass>}
  </section>
}
