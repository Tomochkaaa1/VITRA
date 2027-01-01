import { Activity, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { WidgetGlass, type WidgetBackdrop } from './WidgetGlass'
import { createPortal } from 'react-dom'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { AlignCenter, ArrowUpRight, Minimize, Ellipsis, FileUp, Maximize2, MessageSquareQuote, Minus, Plus, ChevronLeft, ChevronRight, SlidersHorizontal, RectangleEllipsis,
  Repeat, Repeat1, Shuffle, Search, X, Music2, ListMusic, History, UsersRound, Trash2, RotateCcw, Image as ImageIcon } from 'lucide-react'
import { IdlePlayer, openAccess, ServicePicker, services } from './Streaming'
import { android, invoke } from './playerPlatform'
import { MorphDialog, useLiquidMorph, useMorphPress } from './LiquidMorph'
import { LiquidGlass, Refraction } from './LiquidGlass'
import { GlassButtonGroupItem } from './components/liquid-glass/glass-button-group'
import { GlassCard } from './components/liquid-glass/glass-card'
import { followGlass } from './components/liquid-glass/glass-layer'
import '@fontsource/rubik/400.css'
import '@fontsource/rubik/500.css'
import '@fontsource/rubik/600.css'
import '@fontsource/rubik/700.css'
import '@fontsource/rubik/800.css'
import { preparePlayerSwitches, Slider, Toggle } from './Controls'
import { afterSave, defaultPlayerGlass, defaultPlayerIsland, native, playerFont, report, type Config, type Update, type Widget } from './model'
import { useMedia, usePlaybackTime, appName, openPlayer, type Action, type Playback, type PlaylistTrack } from './media'
import { usePlaylistArt } from './artwork'
import { SongText, TextPrompt, useLyrics } from './SongText'
import { LyricsPicker } from './LyricsPicker'
import { LyricsSetup } from './LyricsSetup'
import { MusicIntro } from './MusicIntro'
import { useLyricsView } from './useLyricsView'
import { DuetEditor } from './DuetEditor'
import { useDuet } from './useDuet'
import { Volume } from './Volume'

export { openPlayer }

function PlayerNotice() {
  const [message, show] = useState('')
  useLayoutEffect(() => {
    const failure = (event: Event) => show((event as CustomEvent).detail + '  ×')
    window.addEventListener('failure', failure)
    return () => window.removeEventListener('failure', failure)
  }, [])
  return message ? createPortal(
    <LiquidGlass as="button" surface="action" id="issue" role="alert" onClick={() => show('')}>{message}</LiquidGlass>,
    document.body
  ) : null
}

type Panel = typeof defaultPlayerGlass

function PanelSurface({glass}: {glass: Panel}) {
  const strength = glass.intensity / 100
  const optics = useMemo(() => ({
    tintColor:'#17121c', dark:{tintColor:'#17121c'}, borderColor:'#ffffff',
    borderAlpha:.38 * strength, saturation:1 + .26 * strength,
    bendMode:'bezel' as const, refraction:1.55 * strength, light:.24 * strength,
    dispersion:.28 * strength,
  }),[strength])
  return <GlassCard aria-hidden="true" className="playback-glass" tint={1 - glass.transparency/100}
    blur={glass.blur} optics={optics}/>
}

function SurfaceSettings({title, children, reset, back, close}: {
  title: string; children: React.ReactNode; reset?: () => void; back: () => void; close: () => void
}) {
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => { first.current?.focus({preventScroll:true}) },[])
  return <section id="player-settings" className="text-menu panel-settings" aria-label={title}>
    <Refraction interactive/>
    <div className="row">
      <button ref={first} onClick={back} aria-label="Назад к настройкам"><ChevronLeft/></button>
      <strong>{title}</strong>
      <button onClick={close} aria-label="Закрыть меню"><X/></button>
    </div>
    {children}
    {reset && <button className="reset-panel" onClick={reset}><RotateCcw/>Сбросить оформление</button>}
  </section>
}

// Refresh after a cover change, including when reduced motion skips the fade.
function refreshGlass(image: HTMLImageElement) {
  const stage = image.closest('.music-stage')
  if (stage) followGlass(stage)
}

const ms = (n: number) => Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0')
const progress = (at: number, duration: number) => ({'--progress': (duration ? at / duration * 100 : 0) + '%'}) as CSSProperties

function TrackIcon({kind}: { kind: 'previous' | 'next' | 'play' | 'pause' }) {
  return <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
    {kind === 'pause' ? <>
      <rect x="6" y="3" width="7.5" height="26" rx="2.1"/><rect x="18.5" y="3" width="7.5" height="26" rx="2.1"/>
    </> : kind === 'play'
      ? <path d="M6.5 5.2Q6.5 1.4 10 3.2L28 14Q31 16 28 18L10 28.8Q6.5 30.6 6.5 26.8Z"/>
      : <g transform={kind === 'previous' ? 'translate(32 0) scale(-1 1)' : ''}>
        <path d="M1 7Q1 4.1 3.8 5.8L15 13.9V7Q15 4.1 17.8 5.8L30.2 14.4Q32 16 30.2 17.6L17.8 26.2Q15 27.9 15 25V18.1L3.8 26.2Q1 27.9 1 25Z"/>
      </g>}
  </svg>
}

function Transport({player, compact = false}: {player: Playback; compact?: boolean}) {
  const { media, act } = player
  const control = (key: Action, label: string, icon: React.ReactNode, on?: boolean) =>
    <button className={'key-' + key} aria-label={label} title={label} aria-pressed={on}
      disabled={!media?.can[key]} onClick={() => act(key)}>{icon}</button>
  return <div role="group" aria-label="Управление воспроизведением" className={'transport' + (compact ? ' compact' : '')} onClick={e => e.stopPropagation()}>
    {!compact && control('shuffle','Перемешать',<Shuffle/>,!!media?.shuffle)}
    {control('previous','Предыдущий трек',<TrackIcon kind="previous"/>)}
    {control('toggle', media?.playing ? 'Пауза' : 'Воспроизвести',<TrackIcon kind={media?.playing ? 'pause' : 'play'}/>)}
    {control('next','Следующий трек',<TrackIcon kind="next"/>)}
    {!compact && control('repeat',media?.repeat === 1 ? 'Повтор трека' : 'Повтор',media?.repeat === 1 ? <Repeat1/> : <Repeat/>,!!media?.repeat)}
  </div>
}

function Position({player, compact = false, inert = false}: {player: Playback; compact?: boolean; inert?: boolean}) {
  const {media, act} = player
  const now = usePlaybackTime(player)
  const [preview, scrub] = useState<number | null>(null)
  const [hover, hint] = useState<number | null>(null)
  const [total, showTotal] = useState(false)
  const drag = useRef<number | null>(null)
  const duration = media?.duration || 0
  const enabled = !inert && !!media?.can.seek && duration > 0
  const at = Math.min(preview ?? now, duration)
  function cancel() {
    drag.current = null
    scrub(null)
    hint(null)
  }
  function finish(e: PointerEvent<HTMLInputElement>) {
    if (drag.current !== e.pointerId) return
    const to = Number(e.currentTarget.value)
    cancel()
    if (enabled) void act('seek', to)
  }
  const pointer = preview ?? hover
  const tip = pointer !== null && enabled && {
    'aria-hidden': true, style:{left:'clamp(28px,' + pointer/duration*100 + '%,100% - 28px)'}, children:ms(pointer),
  }
  return <div className={compact ? 'mini-progress' : 'position'} style={progress(at, duration)}>
    {tip && (compact ? <output {...tip}/> : <LiquidGlass as="output" surface="popup" {...tip}/>)}
    <input type="range" min={0} step={0.1} max={duration || 1} aria-label="Позиция трека" aria-valuetext={ms(at)}
      value={at} disabled={!enabled} onPointerDown={e => {
        if (!enabled || e.button !== 0 || !e.isPrimary) return
        drag.current = e.pointerId
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={e => {
        if (!enabled || e.pointerType === 'touch' || drag.current !== null) return
        const box = e.currentTarget.getBoundingClientRect()
        hint(Math.max(0, Math.min(1,(e.clientX-box.left)/box.width)) * duration)
      }}
      onPointerLeave={() => hint(null)}
      onInput={e => drag.current !== null ? scrub(+e.currentTarget.value) : void act('seek', +e.currentTarget.value)}
      onKeyDown={e => {
        if (['ArrowLeft','ArrowRight'].includes(e.key)) {
          e.preventDefault()
          void act('seek', at + (e.key === 'ArrowLeft' ? -5 : 5))
        }
      }}
      onPointerUp={finish} onLostPointerCapture={cancel} onPointerCancel={cancel}/>
    {!compact && <div><span>{duration ? ms(at) : '–:––'}</span>
      <button disabled={!duration} onClick={() => showTotal(!total)}
        title={total ? 'Показать оставшееся время' : 'Показать длительность'}>
        {duration ? total ? ms(duration) : '−' + ms(Math.max(0,duration-at)) : '–:––'}
      </button>
    </div>}
  </div>
}

export function MusicWidget({inert, prefs, backdrop}: {inert: boolean; prefs: Widget; backdrop?: WidgetBackdrop}) {
  const player = useMedia(false, false, inert)
  const {media, cover, error} = player
  return <>
    {prefs.panel && <WidgetGlass prefs={prefs} backdrop={backdrop} tintOpacity={.68} fallback={media ? cover : '/forest.svg'}/>}
    <div className={'mini-player' + (!media ? ' resting' : '')} data-glass-skip="">
      {!inert && <button className="music-open" aria-label="Открыть плеер" onClick={openPlayer}/>}
      {media ? <>
        <img className="mini-cover" src={cover} alt="" draggable={false}/>
        <div className="mini-info">
          <strong>{media.title}</strong><span>{media.artist || appName(media.source)}</span>
          <Position key={player.identity} player={player} compact inert={inert}/>
          {!inert && <Transport player={player} compact/>}
        </div>
      </> : !player.pending && <>
        <span className="idle-note" aria-hidden="true"><Music2/></span>
        <div className="mini-info">
          <strong>{error ? 'Нет доступа' : 'Включите музыку'}</strong>
          <div className="mini-invite">Открыть плеер <ArrowUpRight size={15}/></div>
        </div>
      </>}
    </div>
  </>
}

export function MusicOptions({p, update}: { p: Widget; update: Update }) {
  return <section className="music-options">
    <div className="row">
      <div>
        <h2>Полноэкранный плеер</h2>
        <p>Включите музыку в приложении или браузере и нажмите на обложку.</p>
      </div>
      <button className="pill" onClick={openPlayer}><Maximize2/>Открыть плеер</button>
    </div>
    <Toggle label="Искать текст в LRCLIB" on={!!p.onlineLyrics}
      change={onlineLyrics => update('music', {onlineLyrics})}/>
    <p>В LRCLIB передаются название трека и имя исполнителя. Файлы LRC и TXT можно открыть в меню плеера.</p>
    <Toggle label="Крупные обложки из сети" on={!!p.onlineArt} change={onlineArt => update('music', {onlineArt})}/>
    <p>Для обложек плеера и плейлиста VITRA ищет треки по названию и исполнителю в iTunes и Deezer. Миниатюры Spotify может передать сам сервис.</p>
  </section>
}

function ArtworkDialog({player, close, online, update}: {
  player: Playback; close: () => void; online: boolean; update: Update
}) {
  const box = useRef<HTMLDialogElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const [warning, warn] = useState('')
  const {art,cover,save} = player
  useLayoutEffect(() => {
    const dialog = box.current!
    dialog.showModal()
    return () => dialog.close()
  },[])
  async function replace(data: File | null) {
    warn('')
    try { await save(data) }
    catch (e) { warn((e as Error).message) }
  }
  return <LiquidGlass as="dialog" surface="panel" ref={box} className="lyrics-picker artwork-dialog" aria-label="Обложка трека"
    onCancel={e => {e.preventDefault(); close()}} onClick={e => {if (e.target === box.current) close()}}>
    <div className="picker-body">
      <div className="picker-head"><h2>Обложка трека</h2>
        <LiquidGlass as="button" surface="control" aria-label="Закрыть обложку" onClick={close}><X size={18}/></LiquidGlass>
      </div>
      <div className="art-details">
        <img src={cover} alt=""/>
        <div><strong>{player.media?.title}</strong>
          <p>{art ? art.origin + ' · ' + art.width + ' × ' + art.height : 'Иллюстрация VITRA'}</p>
        </div>
      </div>
      {art?.origin !== 'Свой файл' && <div>
        <Toggle label="Крупные обложки из сети" on={online} change={onlineArt => update('music',{onlineArt})}/>
        <p>Для обложек до 1200 × 1200 и миниатюр плейлиста VITRA отправляет название и исполнителя в iTunes и при необходимости в Deezer.{!android && ' Миниатюры Spotify также загружаются из Spotify.'}</p>
        {player.message && <LiquidGlass as="p" surface="control" role="status" data-active>{player.message}</LiquidGlass>}
      </div>}
      <div className="art-file">
        <input hidden ref={file} type="file" accept="image/png,image/jpeg,image/webp" aria-label="Файл обложки"
          onChange={e => {const item = e.target.files?.[0]; if (item) void replace(item); e.target.value = ''}}/>
        <LiquidGlass as="button" surface="control" onClick={() => file.current?.click()}><FileUp size={18}/>Выбрать файл</LiquidGlass>
        {art?.origin === 'Свой файл' && <LiquidGlass as="button" surface="control" onClick={() => void replace(null)}><RotateCcw size={17}/>Сбросить</LiquidGlass>}
      </div>
      <LiquidGlass as="p" surface="control" role="status" data-active={!!warning}>{warning || 'JPG, PNG или WebP до 12 МБ. Файл сохранится на этом ' + (android ? 'устройстве' : 'компьютере') + ' для текущего трека.'}</LiquidGlass>
    </div>
  </LiquidGlass>
}

function Keyboard({player, close, menu, hide, full, toggle}: {
  player: Playback; close: () => void; menu: boolean; hide: () => void; full: boolean; toggle: () => void
}) {
  const latest = useRef({player, close, menu, hide, full, toggle})
  latest.current = {player, close, menu, hide, full, toggle}
  useEffect(() => {
    function key(e: globalThis.KeyboardEvent) {
      if (e.defaultPrevented || document.querySelector('dialog[open]')) return
      const {player, close, menu, hide, full, toggle} = latest.current
      if (e.key === 'Escape') { e.preventDefault(); if (!e.repeat) menu ? hide() : full ? toggle() : close(); return }
      if (!player.media || e.altKey || e.ctrlKey || e.metaKey || menu || (e.target as Element).closest('textarea,select,input:not([type=range])')) return
      if (e.code === 'KeyF') { if (!e.repeat) toggle(); return }
      if ((e.target as Element).closest('input,[role="toolbar"],.volume-control')) return
      if (e.code === 'Space' && !(e.target as Element).closest('button:focus-visible')) {
        e.preventDefault()
        if (!e.repeat) void player.act('toggle')
      } else if (['ArrowLeft','ArrowRight'].includes(e.key)) {
        e.preventDefault()
        const forward = e.key === 'ArrowRight'
        if (e.shiftKey) void player.act(forward ? 'next' : 'previous')
        else void player.act('seek', player.clock.read() + (forward ? 5 : -5))
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  return null
}

function TrackMini({player, track, current}: {player:Playback; track:PlaylistTrack; current:boolean}) {
  const box = useRef<HTMLSpanElement>(null)
  const [visible,show] = useState(!android)
  useEffect(() => {
    if (!android || !box.current) return
    const observer = new IntersectionObserver(([entry]) => show(entry.isIntersecting))
    observer.observe(box.current)
    return () => observer.disconnect()
  },[])
  const mini = usePlaylistArt(player.media!.source,track,
    player.playlist && visible && !current && !player.fake,player.onlineArt)
  const url = player.fake ? player.cover : current ? player.art?.url : mini
  return <span className="track-mini" ref={box} aria-hidden="true">
    {url ? <img src={url} alt="" draggable={false}/> : <Music2 size={17}/>}
    {current && <i className="equalizer"><i/><i/><i/><i/><i/></i>}
  </span>
}

function TrackRow({player,track,offset,between,empty}: {
  player:Playback; track?:PlaylistTrack; offset:number; between?:PlaylistTrack; empty?:string
}) {
  const current = offset === 0
  const allowed = player.canSelect(offset,track)
  const action = current ? player.media!.playing ? 'Поставить на паузу' : 'Продолжить воспроизведение'
    : offset < 0 ? 'Перейти назад' : 'Перейти вперёд'
  return <li aria-current={current ? 'true' : undefined}>
    <button className="track-choice" type="button" disabled={!allowed}
      aria-disabled={player.switching || !allowed}
      title={allowed ? action : 'Приложение не поддерживает переход к этому треку'}
      onClick={() => void player.selectTrack(offset,track,between)}>
      <span className="queue-label">{action} · </span>
      {track ? <>
        <TrackMini player={player} track={track} current={current}/>
        <span className="track-info"><strong title={track.title}>{track.title || 'Без названия'}</strong>
          {track.artist && <small title={track.artist}>{track.artist}</small>}</span>
        {!!track.duration && <time>{ms(track.duration)}</time>}
      </> : <>
        <span className="queue-mark" aria-hidden="true"><i/></span>
        <span className="queue-empty">{empty}</span>
      </>}
    </button>
  </li>
}

function TrackList({player,tracks,direction}: {player:Playback; tracks:PlaylistTrack[]; direction:number}) {
  return <ol>
    {tracks.map((track,i) => <TrackRow key={i} player={player} track={track}
      offset={direction*(i+1)} between={tracks[i-1]}/>)}
  </ol>
}

function AndroidPlaylist({player, close}: {player:Playback; close: () => void}) {
  const [expanded, expand] = useState(false)
  const {queue, history = [], forward = []} = player.media!
  const next = queue?.next ?? forward
  const previous = queue?.previous.slice().reverse() ?? []
  const fromQueue = previous.length > 0 && (previous.length >= history.length ||
    previous.some((track,i) => track.title !== history[i].title))
  const earlier = fromQueue ? previous : [...previous,...history.slice(previous.length)]
  return <LiquidGlass as="div" surface="panel" className="playlist" role="region" aria-label="Плейлист" id="playlist">
    <div className="playlist-head">
      <h2>Плейлист</h2>
      <LiquidGlass as="button" surface="control" aria-label="Закрыть плейлист" onClick={close}><X size={19}/></LiquidGlass>
    </div>
    <div className="playlist-scroll" tabIndex={0} role="group" aria-label="Треки">
      <section>
        <h3><ListMusic/>{!queue && next.length ? 'Далее по истории' : 'Далее'}
          {next.length > 3 && <button aria-expanded={expanded} onClick={() => expand(!expanded)}>
            {expanded ? 'Свернуть' : 'Все (' + next.length + ')'}
          </button>}
        </h3>
        {next.length ? <TrackList player={player} direction={1} tracks={expanded ? next : next.slice(0,3)}/> :
          <p>{queue ? 'Очередь закончилась' :
            queue === undefined ? 'Загрузка очереди…' : 'Приложение не передало очередь.'}</p>}
      </section>
      <section>
        <h3><History/>{fromQueue ? 'Ранее в очереди' : 'История'}</h3>
        {earlier.length ? <TrackList player={player} direction={-1} tracks={earlier}/> : <p>Здесь появятся прослушанные треки.</p>}
      </section>
    </div>
  </LiquidGlass>
}

function NearbyTracks({player}: {player:Playback}) {
  const media = player.media!
  const {queue, history = [], forward = []} = media
  const before = queue?.previous ?? []
  const next = queue?.next ?? forward
  const tracks = [before.at(-2) ?? history[1], before.at(-1) ?? history[0], media, next[0], next[1]]
  const empty = ['Два трека назад','Предыдущий трек','','Следующий трек','Через один трек']
  return <div id="playlist" aria-label="Плейлист" role="region" aria-live="polite" aria-busy={player.switching}><ol>
    {tracks.map((track,i) => <TrackRow key={i} player={player} track={track} offset={i-2}
      between={tracks[i < 2 ? 1 : 3]} empty={empty[i]}/>)}
  </ol></div>
}

function PlaybackPanel({player, glass, island, mode, artist, album}: {
  player: Playback; glass: Panel; island: typeof defaultPlayerIsland
  mode: 'simple' | 'compact' | 'lyrics'; artist: string; album: string
}) {
  const {media, cover, fake} = player
  if (!media) return null
  return <div className="record-data"
    style={{'--panel-shine':glass.intensity/100, '--panel-tint':1-glass.transparency/100,
      '--panel-frost':glass.blur + 'px'} as CSSProperties}>
    <div className="record-label">
      <strong title={media.title}>{media.title}</strong>
      <span title={album ? artist + ' · ' + album : artist}>{artist}{album && <span className="album-name"> · {album}</span>}</span>
    </div>
    <div className="playback" style={{'--island-matte':island.matte/100,
      '--island-tint':1-island.transparency/100, '--island-rim':island.rim/100} as CSSProperties}>
      <PanelSurface key={cover} glass={glass}/>
      <Position key={player.identity} player={player}/>
      <Transport player={player}/>
      <Volume key={fake ? 'demo' : media.source} source={media.source} demo={fake} mode={mode}/>
    </div>
  </div>
}

// Keep the real Windows session subscribed while the optional silent preview runs.
// Unmounting this preview also disposes its clock, volume state and controls.
function SilentPanel({settings}: {settings: Widget}) {
  const demo = useMedia(true, true)
  return <PlaybackPanel player={demo} artist={demo.media?.artist ?? ''} album=""
    mode={settings.volumeStyle === 'compact' ? 'compact' : 'simple'}
    glass={{...defaultPlayerGlass,...settings.playerGlass}} island={{...defaultPlayerIsland,...settings.playerIsland}}/>
}

export function Player({ config, update, dismiss }: {config: Config; update: Update; dismiss: () => void}) {
  const [example, showExample] = useState(false)
  const step = config.music.onboarding ?? 'welcome'
  const intro = step !== 'done'
  const [leaving, leave] = useState(false)
  const [waitForPlay, wait] = useState(false)
  const [visible, show] = useState(true)
  const [playlist, showPlaylist] = useState(false)
  const queueAnchor = useRef<HTMLDivElement>(null)
  const [menu, more] = useState<boolean | 'glass' | 'island' | 'widget' | 'duet' | 'edit'>(false)
  useEffect(preparePlayerSwitches, [])
  const button = useRef<HTMLDivElement>(null)
  const settingsPanel = () => button.current?.querySelector<HTMLElement>('#player-settings')
  const settingsKey = () => button.current?.querySelector<HTMLButtonElement>('button[aria-expanded]')
  const menuPage = useLiquidMorph(menu, {panel:settingsPanel, anchor:settingsKey, floating:true})
  const listPanel = () => android ? document.querySelector<HTMLElement>('.music-stage .playlist') :
    queueAnchor.current?.querySelector<HTMLElement>('.queue-shell')
  const listKey = () => android ? button.current?.querySelector<HTMLButtonElement>('.playlist-key') :
    queueAnchor.current?.querySelector<HTMLButtonElement>('button')
  const listShown = useLiquidMorph(playlist, {
    panel:listPanel, anchor:() => android ? listKey() : queueAnchor.current,
    items:android ? '.playlist-head,.playlist-scroll :is(h3,li,p)' : ':scope > button > :not(:first-child),.queue-content li',
  })
  const phoneList = android && listShown
  const dialogAnchor = useRef<DOMRect | null>(null)
  const [choosing, chooseService] = useState(false)
  const service = services.find(item => item.id === config.music.streamingService)
  const glass = {...defaultPlayerGlass,...config.music.playerGlass}
  const island = {...defaultPlayerIsland,...config.music.playerIsland}
  const volumeStyle = config.music.volumeStyle === 'compact' ? 'compact' : 'simple'
  const setGlass = (patch: Partial<Panel>) => update('music',{playerGlass:{...glass,...patch}})
  const setIsland = (patch: Partial<typeof defaultPlayerIsland>) => update('music',{playerIsland:{...island,...patch}})
  const reducedMotion = android && !!config.music.reducedMotion
  const session = useMedia(true, example, false, !!config.music.onlineArt, !intro || step === 'style', reducedMotion, playlist)
  const player = waitForPlay && !session.media?.playing && !example ? {...session, media:null} : session
  useEffect(() => { if (session.media?.playing && !session.fake) wait(false) },[session.media?.playing, session.fake])
  const {media, cover, error, fake, art} = player
  const [editingArt, editArt] = useState('')
  useEffect(() => editArt(''),[player.identity])
  const [tone, setTone] = useState({ light:false, color:'165 108 148', cover:'' })
  // Keep the decoded artwork in place while it fades out over the forest.
  const backdrop = media ? cover : tone.cover
  const online = !!config.music.onlineLyrics
  const priority = config.music.lyricsPriority === 'lines' ? 'lines' : 'words'
  const target = config.music.lyricsTranslation
  const language = target === 'ru' || target === 'en' ? target : 'off'
  const [setup, showSetup] = useState(false)
  // A paused track is still useful when reopening step 3. Going through
  // "Continue without music" keeps the demo until playback actually starts.
  const [silentIntro, setSilentIntro] = useState(false)
  const playing = !fake && !!media?.playing
  useEffect(() => {
    if (playing) setSilentIntro(false)
    else if (step === 'listen') setSilentIntro(true)
  }, [step, playing])
  const liveIntro = intro && !fake && !!media && (playing || !silentIntro)
  const lookupOnline = online && (intro ? step === 'lyrics' && liveIntro : visible)
  const lyrics = useLyrics(player, lookupOnline ? 'online' : liveIntro ? 'cached' : 'off', priority)
  const duet = useDuet(player,lyrics,config.music,!intro && visible)
  const automatic = config.music.duetMode !== 'off'
  const duetStatus = !automatic ? 'Выключено' : duet.pending ? 'Проверка…' : duet.layout ? 'Активен' :
    !visible || fake || !lyrics.text ? 'Авто' : 'Нет разметки'
  const vocalFile = useRef<HTMLInputElement>(null)
  const editorPosition = useRef(0)
  const {stage, full, toggle} = useLyricsView(!intro && visible && !!media, reducedMotion)
  const lyricsOnly = android && full && !intro && !!media
  useEffect(() => {
    if (!lyricsOnly) return
    void invoke('full_lyrics', {enabled:true}).catch(report)
    return () => { void invoke('full_lyrics', {enabled:false}).catch(report) }
  }, [lyricsOnly])
  const canFocus = full || (visible && lyrics.status === 'ready')
  function toggleLyrics() {
    if (!canFocus) return
    more(false)
    showPlaylist(false)
    toggle()
  }
  const [lookup, setLookup] = useState<string | null>(null)
  useEffect(() => { setLookup(null) }, [lyrics.key, fake])
  const file = useRef<HTMLInputElement>(null)
  function closePlaylist() {
    showPlaylist(false)
    listKey()?.focus({preventScroll:true})
  }
  const closeMenu = () => { more(false); settingsKey()?.focus({preventScroll:true}) }
  const settingsPress = useMorphPress(!!menu, settingsPanel, () => {
    if (!android) showPlaylist(false)
    more(!menu)
  }, closeMenu)
  const listPress = useMorphPress(playlist, listPanel, () => {
    more(false)
    if (android && full) toggle()
    showPlaylist(!playlist)
  }, closePlaylist)
  const dialog = () => stage.current?.querySelector<HTMLDialogElement>('dialog[open]')
  const servicePress = useMorphPress(choosing, dialog, () => {
    dialogAnchor.current = settingsPanel()?.querySelector('.choose-service')?.getBoundingClientRect() ?? null
    closeMenu()
    chooseService(true)
  }, () => chooseService(false))
  const priorityPress = useMorphPress(setup, dialog, () => {
    dialogAnchor.current = settingsPanel()?.querySelector('.choose-sync')?.getBoundingClientRect() ?? null
    closeMenu()
    showSetup(true)
  }, () => showSetup(false))
  function backToMenu() {
    if (menu==='edit') {
      more('duet')
      requestAnimationFrame(()=>button.current?.querySelector<HTMLButtonElement>('[data-surface=edit]')?.focus())
      return
    }
    more(true)
    requestAnimationFrame(() => button.current?.querySelector<HTMLButtonElement>('[data-surface="' + menu + '"]')?.focus())
  }
  function load() { more(false); file.current?.click() }
  function find() { more(false); showPlaylist(false); show(true); setLookup(lyrics.key) }
  function setOnline(onlineLyrics: boolean) { update('music', {onlineLyrics}) }
  async function close() {
    await afterSave()
    if (android) await invoke('close').catch(report)
    else if (native) await getCurrentWindow().close().catch(report)
    else dismiss()
  }
  function repeatIntro() {
    closeMenu()
    showPlaylist(false)
    showExample(false)
    wait(false)
    update('music', {onboarding:'welcome'})
    void afterSave()
  }
  function finishIntro() {
    leave(true)
    wait(!session.media?.playing)
    showExample(false)
    update('music', {onboarding:'done'})
    void afterSave()
  }
  useEffect(() => {
    if (!menu && !playlist) return
    const outside = (e: globalThis.PointerEvent) => {
      if (!button.current?.contains(e.target as Node)) more(false)
      if (!listKey()?.contains(e.target as Node) && !listPanel()?.contains(e.target as Node) &&
          !(e.target as Element).closest('.transport,.menu-anchor,dialog')) showPlaylist(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [menu, playlist])
  const artist = media ? media.artist || lyrics.artist || appName(media.source) : ''
  const album = media?.album && media.album !== media.title && media.album !== artist ? media.album : ''
  const layout = intro ? 'intro-host' : !media ? 'no-session' : visible || phoneList ? 'split' : 'solo'
  return <div ref={stage} onClickCapture={e => {
    const key = (e.target as Element).closest('button[aria-haspopup=dialog]')
    if (key) dialogAnchor.current = key.getBoundingClientRect()
  }} tabIndex={-1} className={'music-stage ' + layout + (media?.playing ? ' playing' : '') +
      (!intro && media && full ? ' full-lyrics' : '')}
    style={{'--art-color':tone.color, '--player-font':android && config.music.font === 'Georgia' ? 'serif' :
      android && config.music.font === 'Consolas' ? 'monospace' : playerFont(config.music.font)} as CSSProperties}>
    <PlayerNotice/>
    {(intro || leaving) && <MusicIntro step={step} music={config.music} update={update} player={session}
      lyrics={liveIntro ? lyrics : undefined}
      close={close} finish={finishIntro} exited={() => {
        leave(false)
        stage.current?.focus({preventScroll:true})
      }}
      preview={live => live
        ? <PlaybackPanel player={session} glass={glass} island={island} mode={volumeStyle} artist={artist} album={album}/>
        : <SilentPanel settings={config.music}/>}/>}
    {!intro && <>
    {!leaving && <Keyboard player={player} close={playlist && media ? closePlaylist : close} menu={!!menu}
      hide={typeof menu === 'string' ? backToMenu : closeMenu} full={full && !playlist} toggle={toggleLyrics}/>}
    <MorphDialog anchor={() => dialogAnchor.current}>
      {choosing ? <ServicePicker selected={service} close={() => chooseService(false)}
        choose={streamingService => {
          update('music', {streamingService})
          void afterSave()
          chooseService(false)
        }}/> :
      media && setup ? <LyricsSetup initial={priority} finish={value => {
        if (config.music.lyricsPriority !== value) {
          update('music', {lyricsPriority:value})
          void afterSave()
        }
        showSetup(false)
      }}/> :
      player.canSave && editingArt === player.identity ? <ArtworkDialog player={player} close={() => editArt('')}
        online={!!config.music.onlineArt} update={update}/> :
      media && lookup === lyrics.key && !fake ? <LyricsPicker priority={priority} song={media}
        pick={lyrics.pick} close={() => setLookup(null)}/> : null}
    </MorphDialog>
    {media && !fake && <input hidden ref={file} type="file" accept=".lrc,.txt" aria-label="Файл с текстом"
      onChange={e => { showPlaylist(false); show(true); void lyrics.importFile(e.target.files?.[0]); e.target.value = '' }}/>}
    <div className={'atmosphere' + (tone.light ? ' light' : '')} aria-hidden="true"
      onTransitionEnd={() => { if (stage.current) followGlass(stage.current) }}>
      {backdrop && <img key={backdrop} src={backdrop} draggable={false} alt="" onAnimationEnd={e => refreshGlass(e.currentTarget)} onLoad={({currentTarget: img}) => {
        refreshGlass(img)
        // Darken bright covers under the type without altering the sleeve itself.
        const ctx = document.createElement('canvas').getContext('2d')
        if (!ctx) return
        ctx.drawImage(img, 0, 0, 1, 1)
        const [r,g,b] = ctx.getImageData(0,0,1,1).data
        setTone({light:r*.213 + g*.715 + b*.072 > 155, color:[r,g,b].join(' '), cover:backdrop})
      }}/>}
      <div className="atmosphere-shade" data-glass-skip=""/>
    </div>
    {/* Only the atmosphere should appear in the refracted backdrop. */}
    <div className="player-tools" data-glass-skip="" inert={leaving}>
      {!android && media && <div ref={queueAnchor} className="queue-anchor">
        <LiquidGlass as="div" surface="control" className="queue-shell" data-open={listShown}>
          {listShown && <Refraction interactive/>}
          <button type="button" aria-label="Плейлист" title={playlist ? 'Закрыть плейлист' : 'Плейлист'}
            aria-expanded={playlist} aria-controls={playlist ? 'playlist' : undefined}
            {...listPress}>
            <ListMusic aria-hidden="true"/><span>Плейлист</span><X aria-hidden="true"/>
          </button>
          <div className="queue-content" inert={!playlist} aria-hidden={!playlist}><NearbyTracks player={player}/></div>
        </LiquidGlass>
      </div>}
      {media && !lyricsOnly && <div className="source-name">
        <i className="equalizer" aria-hidden="true"><i/><i/><i/><i/><i/></i>
        <span>{appName(media.source)}</span>
      </div>}
      <div className="player-actions">
        {example && !lyricsOnly && <LiquidGlass as="button" surface="action" className="leave-example" onClick={() => showExample(false)}>Выйти из примера</LiquidGlass>}
        <div ref={button} className="menu-anchor">
          <LiquidGlass as="toolbar" aria-label={android ? 'Текст, плейлист и настройки' : 'Текст и настройки'} material="clear" tint={.48} className="lyrics-tools">
            {!lyricsOnly && <GlassButtonGroupItem className="full-lyrics-key" aria-label="Фулл текст" aria-pressed={full}
              disabled={!media || !canFocus} aria-keyshortcuts="F" onClick={toggleLyrics}
              title={full ? 'Вернуть обложку (F)' : 'Фулл текст (F)'}>
              <AlignCenter/><span>Фулл текст</span>
            </GlassButtonGroupItem>}
            {android && !lyricsOnly && <GlassButtonGroupItem className="playlist-key" disabled={!media} aria-pressed={!!media && playlist} aria-label="Плейлист"
              aria-controls={media && playlist ? 'playlist' : undefined} title="Плейлист"
              {...listPress}>
              <ListMusic/>
            </GlassButtonGroupItem>}
            {!lyricsOnly && <GlassButtonGroupItem disabled={!media} aria-pressed={!!media && visible && !full && !phoneList} aria-label="Текст песни"
              onClick={() => { more(false); showPlaylist(false); if (full) toggleLyrics(); else show(phoneList || !visible) }}
              title={!media ? 'Текст песни' : full ? 'Текст с обложкой' : visible && !phoneList ? 'Скрыть текст' : 'Показать текст'}>
              <MessageSquareQuote/>
            </GlassButtonGroupItem>}
            <GlassButtonGroupItem aria-label="Настройки плеера" title="Настройки плеера"
              aria-expanded={!!menu} aria-controls={menu ? 'player-settings' : undefined} {...settingsPress}>
              <Ellipsis/>
            </GlassButtonGroupItem>
          </LiquidGlass>
          {menuPage === 'edit' && <SurfaceSettings title="Правка партий" close={closeMenu} back={backToMenu}>
            {duet.edit ? <DuetEditor key={duet.edit.id} now={editorPosition.current} sheet={lyrics.sheet}
              layout={duet.layout} artists={duet.artists} edits={duet.edit.edits} apply={duet.apply}/> :
              <p>Партии доступны после загрузки текста.</p>}
          </SurfaceSettings>}
          {menuPage === 'duet' && <SurfaceSettings title="Duet Mode" close={closeMenu} back={backToMenu}>
            <div className="duet-detail">
              <div className="player-options duet-options" role="group" aria-label="Режим диалога">
                <button aria-pressed={automatic} onClick={()=>update('music',{duetMode:'auto'})}>Автоматически</button>
                <button aria-pressed={!automatic} onClick={()=>update('music',{duetMode:'off'})}>Выключено</button>
              </div>
              <p>Строки исполнителей появятся слева и справа, общие строки — по центру. Без разметки текст выглядит как обычно.</p>
            </div>
            <Toggle label="Поменять стороны" on={!!config.music.duetSwap} disabled={!automatic}
              change={duetSwap=>update('music',{duetSwap})}/>
            <div className="duet-detail">
              <Toggle label="Имена при смене партии" disabled={!automatic || !!duet.layout?.multiple}
                on={!!config.music.duetNames || !!duet.layout?.multiple} change={duetNames=>update('music',{duetNames})}/>
              <p>Для трёх и более голосов имена видны всегда.</p>
            </div>
            <div className="duet-detail">
              <Toggle label="Искать партии в AMLL" on={!!config.music.duetCommunity} disabled={!automatic || !online}
                change={duetCommunity=>update('music',{duetCommunity})}/>
              <p>{!online && 'Сначала включите поиск в LRCLIB. '}Даже если указан один артист, плеер проверит каталог AMLL с GitHub и запросит разметку по номеру файла.</p>
            </div>
            {automatic && visible && !fake && !!lyrics.text && <>
              <p role="status">{duet.pending ? 'Проверяем разметку…' : duet.layout ? 'Источник партий · '+duet.layout.source :
                duet.custom ? 'Не удалось сопоставить партии. Попробуйте другой файл.' : 'Для этой записи нет подтверждённых партий.'}</p>
              <button className="duet-file" data-surface="edit" disabled={!duet.edit} onClick={()=>{
                editorPosition.current=player.clock.read()+lyrics.offset
                more('edit')
              }}>
                <UsersRound/>Исправить партии<ChevronRight/>
              </button>
              <input hidden ref={vocalFile} type="file" accept=".lrc,.txt,.ttml" aria-label="Файл с партиями"
                onChange={e=>{ void duet.importFile(e.target.files?.[0]); e.target.value='' }}/>
              <button className="duet-file" onClick={()=>vocalFile.current?.click()}><FileUp/>{duet.custom ? 'Заменить разметку' : 'Открыть файл с партиями'}</button>
              <p>Выберите TTML или текст с пометками [Куплет: Имя] в TXT или LRC. Исходные строки и время сохранятся.</p>
              {duet.custom && <button onClick={duet.remove}><Trash2/>Убрать разметку</button>}
            </>}
          </SurfaceSettings>}
          {menuPage === 'glass' && <SurfaceSettings title="Стекло панели" reset={() => setGlass(defaultPlayerGlass)} close={closeMenu} back={backToMenu}>
            <Slider label="Прозрачность" value={glass.transparency} change={transparency => setGlass({transparency})}/>
            <Slider label="Размытие" value={glass.blur} max={40} unit=" px" change={blur => setGlass({blur})}/>
            <Slider label="Интенсивность стекла" value={glass.intensity} change={intensity => setGlass({intensity})}/>
          </SurfaceSettings>}
          {menuPage === 'island' && <SurfaceSettings title="Островок" reset={() => setIsland(defaultPlayerIsland)} close={closeMenu} back={backToMenu}>
            <Slider label="Матовость" value={island.matte} change={matte => setIsland({matte})}/>
            <Slider label="Прозрачность" value={island.transparency} change={transparency => setIsland({transparency})}/>
            <Slider label="Блики" value={island.rim} change={rim => setIsland({rim})}/>
          </SurfaceSettings>}
          {android && menuPage === 'widget' && <SurfaceSettings title="Виджет" close={closeMenu} back={backToMenu}
            reset={() => update('music',{panel:true,transparency:40,blur:22,glass:78,font:'Rubik'})}>
            <Toggle label="Подложка" on={config.music.panel} change={panel => update('music',{panel})}/>
            <Slider label="Прозрачность" value={config.music.transparency} change={transparency => update('music',{transparency})}/>
            <Slider label="Размытие" value={config.music.blur} max={40} unit=" px" change={blur => update('music',{blur})}/>
            <Slider label="Блики" value={config.music.glass} change={glass => update('music',{glass})}/>
            <label className="android-font">Шрифт интерфейса
              <select value={config.music.font} onChange={e => update('music',{font:e.target.value})}>
                <option value="Rubik">Rubik</option><option value="Manrope Variable">Manrope</option>
                <option value="Georgia">С засечками</option><option value="Consolas">Моноширинный</option>
              </select>
            </label>
            <button onClick={() => invoke('pin_widget').catch(report)}>Добавить на главный экран</button>
          </SurfaceSettings>}
          {menuPage === true && <section id="player-settings" className="text-menu" aria-label="Настройки плеера">
            <Refraction interactive/>
            <div className="row"><strong>Настройки плеера</strong><button onClick={closeMenu} aria-label="Закрыть меню"><X size={18}/></button></div>
            {lyricsOnly && <button className="open-panel-settings" onClick={toggleLyrics}>
              <Minimize/>Вернуться к плееру
            </button>}
            <button className="open-panel-settings" data-surface="duet" aria-label="Duet Mode" aria-describedby="duet-status" onClick={()=>more('duet')}>
              <UsersRound/>Duet Mode<small id="duet-status">{duetStatus}</small><ChevronRight/>
            </button>
            {(native || android) && <button className="choose-service" aria-haspopup="dialog" {...servicePress}>
              <Music2/>Стриминговый сервис<small>{service?.name || 'Выбрать'}</small><ChevronRight/>
            </button>}
            {android && <>
              <Toggle label="Меньше анимаций" on={reducedMotion} change={reducedMotion => update('music',{reducedMotion})}/>
              <button data-surface="widget" className="open-panel-settings" onClick={() => more('widget')}><Music2/>Виджет и шрифт<ChevronRight/></button>
              <button onClick={openAccess}><SlidersHorizontal/>Доступ к музыке</button>
            </>}
            <button className="open-panel-settings" data-surface="glass" onClick={() => more('glass')}><SlidersHorizontal/>Стекло панели<ChevronRight/></button>
            <button className="open-panel-settings" data-surface="island" onClick={() => more('island')}><RectangleEllipsis/>Островок<ChevronRight/></button>
            <strong className="lyrics-heading" id="volume-heading">Регулятор громкости</strong>
            <div className="player-options volume-options" role="group" aria-labelledby="volume-heading">
              <button aria-pressed={volumeStyle === 'simple'} onClick={() => update('music',{volumeStyle:'simple'})}>Простой</button>
              <button aria-pressed={volumeStyle === 'compact'} onClick={() => update('music',{volumeStyle:'compact'})}>Компактный</button>
            </div>
            <p>{android ? 'Изменяет общую громкость мультимедиа или подключённого устройства.' :
              'В режиме «Фулл текст» шкала всегда открывается над панелью.'}</p>
            <strong className="lyrics-heading">Обложка</strong>
            <Toggle label="Крупные обложки из сети" on={!!config.music.onlineArt} change={onlineArt => update('music',{onlineArt})}/>
            <p>Для обложек плеера и плейлиста названия и исполнители передаются в iTunes и при необходимости в Deezer.{!android && ' Для очереди Spotify доступны миниатюры из Spotify.'}</p>
            {player.message && <p role="status">{player.message}</p>}
            {player.canSave && <button className="choose-art" aria-label="Обложка трека" aria-haspopup="dialog"
              onClick={() => { closeMenu(); editArt(player.identity) }}>
              <ImageIcon/>Выбрать файл
              {art && <small>{art.origin} · {art.width} × {art.height}</small>}
            </button>}
            <strong className="lyrics-heading">Текст песни</strong>
            <div className="translation-settings">
              <strong id="translation-heading">Автоперевод</strong>
              <div className="player-options translation-options" role="group" aria-labelledby="translation-heading"
                aria-describedby="translation-info">
                {([['off','Выключен'],['ru','Русский'],['en','Английский']] as const).map(([value,label]) =>
                  <button key={value} aria-pressed={language === value} onClick={() => update('music',{lyricsTranslation:value})}>
                    {label}
                  </button>)}
              </div>
              <p id="translation-info">При включении VITRA отправляет строки в Google Переводчик, в том числе из ваших файлов LRC и TXT.</p>
            </div>
            {media && <>
              <button className="choose-sync" aria-haspopup="dialog" {...priorityPress}>
                <MessageSquareQuote/>Приоритет поиска
                <small>{priority === 'words' ? 'По словам' : 'По строкам'}</small><ChevronRight/>
              </button>
              {!fake && <>
                <Toggle label="Искать в LRCLIB" on={online} change={setOnline}/>
                <p>Для автопоиска в LRCLIB передаются название песни и исполнитель.</p>
                {!lyrics.local && <button aria-haspopup="dialog" onClick={find}><Search/>Найти текст</button>}
                {lyrics.source && <p>{lyrics.source} · {lyrics.sheet.lines.some(l => l.words) ? 'По словам' :
                  lyrics.sheet.timed ? 'По строкам' : 'Без меток'}</p>}
                {lyrics.picked && <button onClick={() => { lyrics.reload(); more(false) }}>
                  <RotateCcw/>Сбросить выбор</button>}
                <button onClick={load}><FileUp/>Открыть LRC или TXT</button>
                {lyrics.local && <button onClick={lyrics.remove}><Trash2/>Убрать свой текст</button>}
              </>}
              {lyrics.sheet.timed && !!media.duration && <>
                <div className="offset">
                  <button aria-label="Замедлить текст" onClick={() => lyrics.changeOffset(lyrics.offset-0.2)}><Minus/></button>
                  <button onClick={() => lyrics.changeOffset(0)} title="Сбросить сдвиг">Сдвиг {lyrics.offset > 0 ? '+' : ''}{lyrics.offset.toFixed(1)} с</button>
                  <button aria-label="Ускорить текст" onClick={() => lyrics.changeOffset(lyrics.offset+0.2)}><Plus/></button>
                </div>
                <p>Плюс показывает строки раньше, минус — позже.</p>
              </>}
              <p>{android ? 'Нажмите на строку для перемотки. Доступные кнопки зависят от музыкального приложения.' :
                'Пробел — пауза. Стрелки ← и → перематывают на 5 секунд. С Shift они переключают треки.'}</p>
            </>}
            <button onClick={repeatIntro} aria-haspopup="dialog"><RotateCcw/>Повторить знакомство с VITRA</button>
            {(native || android) && <button onClick={() => { showExample(!example); show(true); more(false) }}>
              <Music2/>{example ? 'Вернуться к музыке' : 'Пример без звука'}</button>}
          </section>}
        </div>
        {!lyricsOnly && <LiquidGlass as="trigger" className="exit-fullscreen w-10 !px-0" icon={<Minimize/>} tint={.48} pull={false}
          aria-label="Выйти из полноэкранного режима" title="Выйти из полноэкранного режима (Esc)" onClick={close}/>}
      </div>
    </div>
    {media ? <div className="player-body" data-glass-skip="" inert={leaving}>
      <Activity mode={lyricsOnly ? 'hidden' : 'visible'}>
        <div className="record">
          <div className="sleeve" aria-hidden={full}>
            <img src={cover} key={cover} draggable={false} alt={media.album ? 'Обложка «' + media.album + '»' : ''}/>
            {!full && player.canSave && !config.music.onlineArt && (art?.origin === 'Windows' || art?.origin === 'Android') && art.side < 600 &&
              <LiquidGlass as="button" surface="action" type="button" className="find-hd" aria-haspopup="dialog" title={art.width+' × '+art.height+' · Настройки обложки'}
                onClick={() => editArt(player.identity)}>Найти HD</LiquidGlass>}
          </div>
          <PlaybackPanel player={player} glass={glass} island={island} mode={full ? 'lyrics' : volumeStyle}
            artist={artist} album={album}/>
        </div>
      </Activity>
      {phoneList ? <AndroidPlaylist key={media.source} player={player} close={closePlaylist}/> : visible && (lyrics.status === 'ready'
          ? <SongText key={player.identity} lyrics={lyrics} player={player} full={full} language={language}
              layout={duet.layout} swap={!!config.music.duetSwap} names={!!config.music.duetNames}/>
          : <TextPrompt lyrics={lyrics} enable={() => setOnline(true)} load={load} find={find}/>)}
    </div> : !player.pending && <IdlePlayer error={error} service={service} select={() => chooseService(true)}/>}
    </>}
  </div>
}
