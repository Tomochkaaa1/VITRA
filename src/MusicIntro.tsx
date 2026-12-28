import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowRight, ArrowUpRight, Check, ChevronLeft, Minimize, Play } from 'lucide-react'
import { LiquidGlass } from './LiquidGlass'
import { Slider } from './Controls'
import { LyricsChoices } from './LyricsSetup'
import { openAccess, openService, services } from './Streaming'
import { android } from './playerPlatform'
import { afterSave, defaultPlayerGlass, type MusicStep, type Update, type Widget } from './model'
import type { Playback } from './media'
import type { Sheet } from './lyrics'
import { followGlass } from './components/liquid-glass/glass-layer'
import './music-intro.css'

type Screen = Exclude<MusicStep, 'done'>
const stageNumber = {welcome:1, service:2, listen:2, lyrics:3, style:4, ready:5}
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const sources = ['spotify','yandex','apple','vk','youtube'].map(id => services.find(s => s.id === id)!)

const Progress = memo(function Progress({index}: {index: number}) {
  return <LiquidGlass as="div" surface="popup" className="intro-progress" role="progressbar"
    aria-label="Знакомство с VITRA Music" aria-valuemin={1} aria-valuemax={5} aria-valuenow={index}
    aria-valuetext={'Шаг ' + index + ' из 5'} style={{'--step':index-1} as CSSProperties}>
    {[1,2,3,4,5].map(i => <span key={i} data-past={i < index}/>)}
    <LiquidGlass as="i" surface="lens"/>
  </LiquidGlass>
})

// Studio highlights stay still. The label and the pressed vinyl turn underneath.
const Vinyl = memo(function Vinyl({cover, icon, ready}: {cover?: string; icon?: string; ready?: boolean}) {
  return <div className="intro-album" aria-hidden="true" data-glass-skip="">
    <div className="intro-disc">
      <div className="intro-press">
        <div className="intro-label"><b>VITRA</b><span>33 ⅓</span></div>
      </div>
    </div>
    <div className="intro-jacket">
      {cover && <img className="intro-cover" key={cover} src={cover} alt="" draggable={false}/>}
      {icon && <img className="intro-mark" src={icon} alt="" draggable={false}/>}
    </div>
    {ready && <LiquidGlass as="i" surface="lens" className="intro-check"><Check strokeWidth={2.6}/></LiquidGlass>}
  </div>
})

function Listen({service, next, error}: {service: typeof services[number]; next: () => void; error: boolean}) {
  const [status, set] = useState<'idle'|'opening'|'waiting'|'error'>('idle')
  async function launch() {
    set('opening')
    try { await openService(service); set('waiting') }
    catch { set('error') }
  }
  if (android && error) return <>
    <Vinyl icon={service.icon}/>
    <h1 id="intro-title">Подключи музыку</h1>
    <p>Разреши VITRA Плееру доступ к уведомлениям в Android, чтобы видеть трек и управлять музыкой. Содержимое сообщений VITRA не читает.</p>
    <div className="intro-actions">
      <LiquidGlass as="button" surface="action" className="intro-primary" onClick={openAccess}>Открыть настройки<ArrowUpRight/></LiquidGlass>
      <LiquidGlass as="button" surface="action" onClick={next}>Продолжить без музыки</LiquidGlass>
    </div>
  </>
  return <>
    <Vinyl icon={service.icon}/>
    <h1 id="intro-title">Давай включим музыку</h1>
    <p>Включи любимый трек, чтобы настроить плеер прямо во время прослушивания.</p>
    <div className="intro-actions">
      <LiquidGlass as="button" surface="action" className="intro-primary" onClick={launch} disabled={status === 'opening'}>
        Открыть {service.name}<ArrowUpRight/>
      </LiquidGlass>
      <LiquidGlass as="button" surface="action" onClick={next}>Продолжить без музыки</LiquidGlass>
    </div>
    <div className="intro-status" role="status">
      {status === 'error' ? 'Не удалось открыть сервис. Попробуй ещё раз или открой его вручную.'
        : error ? 'Нет доступа к музыке в Windows. Можно продолжить без звука.'
        : status === 'waiting' ? 'Ждём начала воспроизведения…' : ''}
    </div>
  </>
}

type IntroProps = {
  step: MusicStep; music: Widget; update: Update; player: Playback
  lyrics?: {sheet: Sheet; offset: number}
  close: () => void; finish: () => void; exited: () => void; preview: (live: boolean) => ReactNode
}

function Personalize({music, player, update, next, preview}: Pick<IntroProps,'music'|'player'|'update'|'preview'> & {next: () => void}) {
  const glass = {...defaultPlayerGlass,...music.playerGlass}
  const compact = music.volumeStyle === 'compact'
  // Pausing from the preview must leave its play button available.
  const playing = !player.fake && !!player.media?.playing
  const [source, heard] = useState<string>()
  useEffect(() => { if (playing) heard(player.identity) }, [playing, player.identity])
  const live = playing || (!!player.media && source === player.identity)
  const cover = live ? player.cover : '/sundown.png'
  const panel = useRef<HTMLDivElement>(null)
  const previous = useRef<DOMRect>(undefined)
  function chooseVolume(volumeStyle: 'compact' | 'simple') {
    if (compact === (volumeStyle === 'compact')) return
    previous.current = panel.current?.querySelector('.playback-glass')?.getBoundingClientRect()
    update('music', {volumeStyle})
    void afterSave()
  }
  useLayoutEffect(() => {
    const surface = panel.current?.querySelector('.playback-glass')
    const start = previous.current
    previous.current = undefined
    if (!surface || !start || still()) return
    const end = surface.getBoundingClientRect()
    if (!end.height) return
    const motion = surface.animate([
      {transformOrigin:'top', transform:'translateY(' + (start.top-end.top) + 'px) scaleY(' + start.height/end.height + ')'},
      {transformOrigin:'top', transform:'none'}
    ], {duration:320, easing:'cubic-bezier(.22,.86,.27,1)'})
    followGlass(surface)
    return () => motion.cancel()
  },[compact])
  return <>
    <h1 id="intro-title">Последние штрихи</h1>
    <p>Настрой плеер так, как нравится именно тебе.</p>
    <div className="intro-columns">
      <div className="intro-sample" role="group" aria-label="Предпросмотр плеера">
        <div className="intro-halo" aria-hidden="true">
          <img src={cover} alt="" onLoad={e => followGlass(e.currentTarget.closest('.intro-sample')!)}/>
        </div>
        <div className="intro-track" data-glass-skip="">
          <Vinyl cover={cover}/>
          <div ref={panel} className="intro-panel">{preview(live)}</div>
          {!live && <span className="intro-demo">Пример без звука</span>}
        </div>
      </div>
      <div className="intro-personal" data-glass-skip="">
        <h2 id="intro-volume">Регулятор громкости</h2>
        <LiquidGlass as="div" surface="popup" className="intro-switch" role="group" aria-labelledby="intro-volume" data-compact={compact}>
          <LiquidGlass as="i" surface="lens"/>
          {(['simple','compact'] as const).map(mode => {
            const active = compact === (mode === 'compact')
            return <LiquidGlass as="button" key={mode} surface="control" aria-pressed={active}
              onClick={() => chooseVolume(mode)}>
              {active && <Check size={16}/>}{mode === 'simple' ? 'Простой' : 'Компактный'}
            </LiquidGlass>
          })}
        </LiquidGlass>
        <Slider label="Прозрачность стекла" color="#b8bc83" value={glass.transparency}
          change={transparency => update('music',{playerGlass:{...glass,transparency}})}/>
        <LiquidGlass as="button" surface="action" className="intro-primary" onClick={next}>Продолжить<ArrowRight/></LiquidGlass>
      </div>
    </div>
  </>
}

// Animate only the travelling sleeve and the opacity of the scene. The destination
// is the actual player layout, including its small cover on portrait displays.
function revealPlayer(root: HTMLElement, done: () => void) {
  if (still()) { done(); return }
  const cover = root.querySelector<HTMLElement>('[data-page="ready"] .intro-cover')
  const target = root.parentElement?.querySelector<HTMLElement>('.player-body .sleeve')
  const animations: Animation[] = []
  if (cover && target) {
    const a = cover.getBoundingClientRect(), b = target.getBoundingClientRect()
    // The player's own entrance lifts the body a few pixels. Measure where
    // it will settle, without cancelling or changing that animation.
    const body = target.closest<HTMLElement>('.player-body')!
    const lift = body.getBoundingClientRect().top - body.offsetTop - root.parentElement!.getBoundingClientRect().top
    const offset = (b.left - a.left + (b.width - a.width)/2) + 'px,' + (b.top - lift - a.top + (b.height - a.height)/2) + 'px'
    const jacket = cover.parentElement!
    animations.push(jacket.animate([
      {transform:'none'}, {transform:'translate(' + offset + ') scale(' + b.width/a.width + ')', borderRadius:getComputedStyle(target).borderRadius}
    ], {duration:560, easing:'cubic-bezier(.27,.05,.17,1)', fill:'forwards'}))
    animations.push(target.animate([{opacity:0},{opacity:0},{opacity:1}], {delay:500, duration:60, fill:'backwards'}))
    animations.push(root.querySelector('.intro-sky')!.animate([{opacity:1},{opacity:0}],
      {delay:150, duration:390, easing:'ease-in-out', fill:'forwards'}))
    root.querySelectorAll('.intro-nav,.intro-page > :not(.intro-album)').forEach(element => {
      animations.push(element.animate([{opacity:1},{opacity:0}],{duration:160, fill:'forwards'}))
    })
  }
  const travel = animations.length > 0
  const fade = root.animate([{opacity:1}, {opacity:0}], {
    delay:travel ? 560 : 0, duration:travel ? 80 : 340, easing:'ease-in-out', fill:'forwards'
  })
  fade.onfinish = done
  return () => { fade.onfinish = null; fade.cancel(); animations.forEach(a => a.cancel()) }
}

export function MusicIntro({step, music, update, player, lyrics, close, finish, exited, preview}: IntroProps) {
  const root = useRef<HTMLDivElement>(null)
  const view = useRef<HTMLDivElement>(null)
  const service = sources.find(item => item.id === music.streamingService)
  const playing = !player.fake && !!player.media?.playing
  const priority = music.lyricsPriority === 'lines' ? 'lines' : 'words'
  const [page, display] = useState<Screen>(() => step === 'done' ? 'welcome' : step)
  const [checking, check] = useState(false)
  const leaving = step === 'done'
  const changing = !leaving && page !== step
  const index = stageNumber[page]
  const onExit = useRef(exited)
  onExit.current = exited
  function go(onboarding: Screen, changes: Partial<Widget> = {}) {
    update('music', {...changes, onboarding})
    void afterSave()
  }
  function chooseService(streamingService: string) {
    // The last poll may predate a pause or the start of playback. Persist the
    // selection now, but don't advance on a stale "playing" response.
    check(true)
    go('listen', {streamingService})
    void player.refresh().finally(() => check(false))
  }
  function back() {
    if (page === 'service') go('welcome')
    if (page === 'listen') go('service')
    if (page === 'lyrics') go(!playing && service ? 'listen' : 'service')
    if (page === 'style') go('lyrics')
    if (page === 'ready') go('style')
  }
  useLayoutEffect(() => {
    if (step === 'listen') {
      if (!service) go('service')
      else if (playing && !checking) go('lyrics')
    }
  },[step, playing, service, checking])
  useLayoutEffect(() => {
    if (step === 'done') return revealPlayer(root.current!, () => onExit.current())
    if (page === step) return
    if (still()) { display(step); return }
    const timer = window.setTimeout(() => display(step), 190)
    return () => clearTimeout(timer)
  },[step, page])
  useLayoutEffect(() => {
    const box = view.current!
    box.scrollTop = 0
    const focus = box.querySelector<HTMLElement>('.sync-options input:checked, .intro-source[aria-pressed=true], h1[tabindex]') ??
      box.querySelector<HTMLElement>('.intro-source, .intro-primary')
    focus?.focus({preventScroll:true})
  },[page])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.defaultPrevented || leaving) return
      if (e.repeat && (e.key === 'Enter' || e.code === 'Space')) e.preventDefault()
      if (e.repeat) return
      if (e.key === 'Escape') { e.preventDefault(); close() }
      if (!changing && e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); back() }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  },[leaving, changing, page, playing, service])
  return <div className="music-intro" role="dialog" aria-modal="true" aria-labelledby={page === 'lyrics' ? 'sync-title' : 'intro-title'}
    ref={root} data-page={page} data-leaving={leaving} inert={leaving}>
    <div className="intro-sky" aria-hidden="true"/>
    <div className="intro-nav" data-glass-skip="">
      {index > 1 && <LiquidGlass as="button" surface="action" className="intro-back" disabled={changing}
        aria-keyshortcuts="Alt+ArrowLeft" onClick={back}><ChevronLeft/>Назад</LiquidGlass>}
      <Progress index={index}/>
      <div>
        {index > 1 && index < 5 && <LiquidGlass as="button" surface="action" onClick={finish}>Пропустить</LiquidGlass>}
        <LiquidGlass as="button" surface="action" className="intro-close" aria-label="Закрыть плеер и сохранить прогресс"
          title="Закрыть плеер и сохранить прогресс (Esc)" onClick={close}><Minimize/></LiquidGlass>
      </div>
    </div>
    <div ref={view} className="intro-scroll">
      <div key={page} className="intro-page" data-changing={changing} inert={changing}>
        {page === 'welcome' && <>
          <Vinyl/>
          <h1 id="intro-title" tabIndex={-1} onKeyDown={e => {
            if (!e.repeat && (e.key === 'Enter' || e.code === 'Space')) { e.preventDefault(); go('service') }
          }}>Привет. Это VITRA Music.</h1>
          <p>Твоя музыка. Твой стиль. Твои эмоции.</p>
          <div className="intro-actions">
            <LiquidGlass as="button" surface="action" className="intro-primary" onClick={() => go('service')}>Настроить плеер<ArrowRight/></LiquidGlass>
            <LiquidGlass as="button" surface="action" onClick={finish}>Пропустить</LiquidGlass>
          </div>
        </>}
        {page === 'service' && <>
          <Vinyl/>
          <h1 id="intro-title">Где ты слушаешь музыку?</h1>
          <div className="intro-sources" role="group" aria-label="Основной музыкальный сервис" onKeyDown={e => {
            if (!['ArrowLeft','ArrowUp','ArrowRight','ArrowDown'].includes(e.key) || e.altKey) return
            e.preventDefault()
            const buttons = Array.from(e.currentTarget.querySelectorAll('button'))
            const direction = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1
            buttons[(buttons.indexOf(e.target as HTMLButtonElement) + direction + buttons.length) % buttons.length].focus()
          }}>
            {sources.map(item => <LiquidGlass key={item.id} as="button" surface="action" className="intro-source"
              aria-pressed={item === service} onClick={() => chooseService(item.id)}>
              <img src={item.icon} alt="" draggable={false}/>{item.name}
              {item === service && <Check aria-hidden="true"/>}
            </LiquidGlass>)}
          </div>
        </>}
        {page === 'listen' && service && <Listen service={service} error={player.error} next={() => go('lyrics')}/>}
        {page === 'lyrics' && <LiquidGlass as="div" surface="panel" className="sync-setup" data-mode={priority}>
          <LyricsChoices mode={priority} select={lyricsPriority => go('lyrics',{lyricsPriority})}
            song={lyrics && player.media ? {cover:player.art?.url, title:player.media.title, artist:player.media.artist,
              sheet:lyrics.sheet, time:player.media.position + lyrics.offset} : undefined}
            submit={() => go('style',{lyricsPriority:priority})}/>
        </LiquidGlass>}
        {page === 'style' && <Personalize music={music} player={player} update={update} preview={preview} next={() => go('ready')}/>}
        {page === 'ready' && <>
          <Vinyl ready cover={playing ? player.cover : undefined}/>
          <h1 id="intro-title">Теперь всё по-твоему.</h1>
          <p>Наслаждайся музыкой вместе с VITRA.</p>
          <div className="intro-actions">
            <LiquidGlass as="button" surface="action" className="intro-primary" onClick={finish}><Play fill="currentColor"/>Начать слушать</LiquidGlass>
          </div>
        </>}
      </div>
    </div>
  </div>
}
