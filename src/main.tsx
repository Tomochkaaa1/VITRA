import { createRoot } from 'react-dom/client'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import {
  AlignCenterVertical,
  ChevronDown,
  Scan,
  Monitor,
  Settings,
  Clock3,
  MemoryStick,
  Music2,
  Wifi,
  StickyNote,
  Expand,
  Shrink,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Minus,
  Square,
  X,
  Power,
  FolderOpen,
} from 'lucide-react'
import {
  afterSave,
  chooseFace,
  displayFor,
  connect,
  defaults,
  fit,
  ids,
  names,
  native,
  report,
  styles,
  useConfig,
  widgetId,
  type Config,
  type Id,
  type Update,
  type Widget,
} from './model'
import { Clock, Floating, useWallpaper, WidgetView } from './Widgets'
import { AppControls, Editor, Inspector, Toggle } from './Controls'
import { Player, MusicOptions } from './Music'
import '@fontsource-variable/manrope/index.css'

import './font.css'
import './styles.css'
import './music.css'
import './liquid-glass.css'

const icons = { clock: Clock3, memory: MemoryStick, network: Wifi, notes: StickyNote, music: Music2 }
type Page = Id | 'desktop' | 'settings'
function Navigation({ page, select, config, toggle }: {
  page: Page
  select: (page: Page) => void
  config: Config
  toggle: (id: Id) => void
}) {
  return (
    <nav className="sidebar" aria-label="Разделы">
      <div className="brand" data-tauri-drag-region>
        <img draggable="false" alt="" src="/vitra.svg" />
        VITRA
      </div>
      <div className="widget-links">
        <h2>Виджеты</h2>
        {ids.map((id) => {
          const Icon = icons[id]
          const visible = config[id].enabled
          const action = visible ? 'Скрыть с рабочего стола' : 'Показать на рабочем столе'
          return (
            <div className="widget-link" key={id}>
              <button
                onClick={() => select(id)}
                aria-pressed={page === id}
                aria-description={visible ? 'На рабочем столе' : 'Скрыт'}
              >
                <Icon />{names[id]}
              </button>
              <button
                className="visibility"
                aria-label={action + ' «' + names[id] + '»'}
                title={action}
                data-visible={visible}
                onClick={() => toggle(id)}
              >
                {visible ? <Eye /> : <EyeOff />}
              </button>
            </div>
          )
        })}
      </div>
      <div className="page-links">
        <button aria-pressed={page === 'desktop'} onClick={() => select('desktop')}>
          <Monitor />Рабочий стол
        </button>
        <button aria-pressed={page === 'settings'} onClick={() => select('settings')}>
          <Settings />Настройки
        </button>
      </div>
    </nav>
  )
}
function WindowControls() {
  const windowHandle = native ? getCurrentWindow() : null
  return (
    <header data-tauri-drag-region>
      {windowHandle && (
        <div className="system">
          <button aria-label="Свернуть" onClick={() => windowHandle.minimize()}>
            <Minus />
          </button>
          <button aria-label="Развернуть" onClick={() => windowHandle.toggleMaximize()}>
            <Square />
          </button>
          <button
            aria-label="Закрыть в трей"
            onClick={async () => {
              await afterSave()
              await windowHandle.close()
            }}
          >
            <X />
          </button>
        </div>
      )}
    </header>
  )
}
function Preview({ id, p, wallpaper, noteDraft }: { id: Id; p: Widget; wallpaper: string; noteDraft?: string }) {
  const [big, expand] = useState(false)
  const expandButton = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const wasExpanded = useRef(false)
  useLayoutEffect(() => {
    if (big) dialog.current?.showModal()
    if (big || wasExpanded.current) expandButton.current?.focus({ preventScroll: true })
    wasExpanded.current = big
  }, [big])
  const base = defaults(id)
  const factor = Math.sqrt(p.w / base.w)
  const ratio = p.w / p.h
  const style = {
    width:
      'min(' +
      Math.min(83, (id === 'clock' ? 54 : id === 'music' ? 60 : 44) * factor) +
      'cqw,' +
      (p.face === 'Prism' ? 86 : Math.min(80, 70 * factor)) * ratio +
      'cqh)',
    aspectRatio: ratio,
  } as CSSProperties
  const scene = (
    <div className="scenery" style={{ backgroundImage: wallpaper ? 'url(' + wallpaper + ')' : undefined }}>
      <div className="framing" style={style}>
        <WidgetView key={id + wallpaper} id={id} p={p} preview noteDraft={noteDraft} />
      </div>
      <button
        ref={expandButton}
        className="over expand"
        aria-label={big ? 'Свернуть просмотр' : 'Развернуть просмотр'}
        onClick={() => big ? dialog.current?.close() : expand(true)}
      >
        {big ? <Shrink /> : <Expand />}
      </button>
    </div>
  )
  return (
    <div className={'preview' + (big ? ' full' : '')}>
      {big ? (
        <dialog
          ref={dialog}
          aria-label={'Просмотр · ' + names[id]}
          onClose={() => expand(false)}
          onKeyDown={(e) => {
            if (e.key !== 'Tab') return
            const controls = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(
              'button:enabled, input:enabled, a[href], [tabindex="0"]'
            )).filter((el) => el.tabIndex >= 0 && el.getClientRects().length)
            const first = controls[0]
            const last = controls[controls.length - 1]
            if (e.target === (e.shiftKey ? first : last)) {
              e.preventDefault()
              const next = e.shiftKey ? last : first
              next.focus()
            }
          }}
        >
          {scene}
        </dialog>
      ) : scene}
    </div>
  )
}
function Gallery({
  id,
  wallpaper,
  config,
  update,
}: {
  id: Id
  wallpaper: string
  config: Config
  update: Update
}) {
  const p = config[id]
  const edit = (changes: Partial<Widget>) => update(id, changes)
  return (
    <main className="gallery">
      <div className="toolbar row">
        <h1>{names[id]}</h1>
        <Toggle label="На рабочем столе" on={p.enabled} change={(enabled) => edit({ enabled })} />
      </div>
      <div className="workspace">
        <section className={'showcase showcase-' + id}>
          {id !== 'notes' && <Preview id={id} p={p} wallpaper={wallpaper} />}
          {id === 'clock' ? (
            <>
              <h2>Стиль часов</h2>
              <div className="faces">
                {styles.map((face) => (
                  <button
                    key={face}
                    aria-label={face}
                    aria-pressed={p.face === face}
                    onClick={() => edit(chooseFace(p, face, config.locked))}
                  >
                    <div className="sample">
                      <Clock mini p={{ ...p, face }} />
                    </div>
                    {face}
                  </button>
                ))}
              </div>
              <div className="clock-settings">
                {p.face !== 'Prism' && (
                  <Toggle label="Дата" on={p.date} change={(date) => edit({ date })} />
                )}
                <Toggle label="Секунды" on={p.seconds} change={(seconds) => edit({ seconds })} />
                {p.face !== 'Analog' && (
                  <Toggle label="24 часа" on={p.format24} change={(format24) => edit({ format24 })} />
                )}
              </div>
            </>
          ) : id === 'music' ? (
            <MusicOptions p={p} update={update} />
          ) : id === 'notes' ? (
            <Editor
              file={p.file}
              edit={edit}
              preview={(draft) => <Preview id={id} p={p} wallpaper={wallpaper} noteDraft={draft} />}
            />
          ) : (
            <div className="clock-settings">
              <Toggle label="График за минуту" on={p.graph} change={(graph) => edit({ graph })} />
              <span>
                {id === 'memory' ? 'Использование оперативной памяти' : 'Скорость загрузки и отправки данных'}
              </span>
            </div>
          )}
        </section>
        <Inspector display={displayFor(config.displays, p.monitor)} key={id} id={id} p={p} edit={edit} locked={config.locked} />
      </div>
    </main>
  )
}
function Desktop({ config, update, wallpaper, id, select }: {
  config: Config
  update: Update
  wallpaper: string
  id: Id
  select: (id: Id) => void
}) {
  const p = config[id]
  const locked = config.locked
  const grab = useRef({ x: 0, y: 0, w: 0, h: 0 })
  const displays = config.displays
  const screen = displayFor(displays, p.monitor)
  const offline = p.monitor && p.monitor !== screen.id
  const left = Math.min(...displays.map((d) => d.x))
  const top = Math.min(...displays.map((d) => d.y))
  const w = Math.max(...displays.map((d) => d.x + d.width)) - left
  const h = Math.max(...displays.map((d) => d.y + d.height)) - top
  const position = (x: number, y: number, width: number, height: number) => ({
    left: ((x - left) / w) * 100 + '%', top: ((y - top) / h) * 100 + '%',
    width: (width / w) * 100 + '%', height: (height / h) * 100 + '%',
  })
  const centerX = (screen.width / screen.scale - p.w) / 2
  const centerY = (screen.height / screen.scale - p.h) / 2
  return (
    <main className="desktop">
      <div className="row">
        <h1>Рабочий стол</h1>
        <button className="pill" onClick={() => update('general', { locked: !locked })}>
          {locked ? <Lock /> : <Unlock />}
          {locked ? 'Разблокировать' : 'Заблокировать'}
        </button>
      </div>
      <div className="workspace">
        <div className="layout-preview">
          <div
            className={'map' + (locked ? ' frozen' : '')}
            style={{ aspectRatio: w / h, maxWidth: (65 * w) / h + 'vh' }}
          >
            {displays.map((d) => (
              <div
                key={d.id}
                className="scenery monitor"
                data-selected={p.enabled && screen === d}
                style={{
                  ...position(d.x, d.y, d.width, d.height),
                  backgroundImage: wallpaper ? 'url(' + wallpaper + ')' : undefined,
                }}
              >
                {displays.length > 1 && <span className="monitor-number">{d.number}</span>}
                {p.enabled && screen === d && p.centerX && <div className="axis" aria-hidden="true" />}
              </div>
            ))}
            {ids
              .filter((i) => config[i].enabled)
              .map((i) => {
                const b = config[i]
                const d = displayFor(displays, b.monitor)
                return (
                  <button
                    key={i}
                    aria-label={names[i]}
                    aria-pressed={i === id}
                    className={'pin' + (b.centerX ? ' vertical' : '')}
                    style={position(d.x + b.x * d.scale, d.y + b.y * d.scale, b.w * d.scale, b.h * d.scale)}
                    onPointerDown={(e) => {
                      select(i)
                      const r = e.currentTarget.getBoundingClientRect()
                      grab.current = {
                        x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, w: b.w, h: b.h,
                      }
                      e.currentTarget.setPointerCapture(e.pointerId)
                    }}
                    onPointerMove={(e) => {
                      if (locked || !e.currentTarget.hasPointerCapture(e.pointerId)) return
                      const r = e.currentTarget.parentElement!.getBoundingClientRect()
                      const x = left + ((e.clientX - r.left) * w) / r.width
                      const y = top + ((e.clientY - r.top) * h) / r.height
                      const dest = displays.find((m) =>
                        x >= m.x && x < m.x + m.width && y >= m.y && y < m.y + m.height) ?? d
                      const g = grab.current
                      update(i, {
                        monitor: dest.id, w: g.w, h: g.h,
                        x: (x - dest.x) / dest.scale - g.x * g.w,
                        y: (y - dest.y) / dest.scale - g.y * g.h,
                      })
                    }}
                    onClick={() => select(i)}
                    onFocus={() => select(i)}
                    onKeyDown={(e) => {
                      if (!locked && e.key.startsWith('Arrow')) {
                        e.preventDefault()
                        select(i)
                        update(i, {
                          x: b.x + (e.key === 'ArrowRight' ? 8 : e.key === 'ArrowLeft' ? -8 : 0),
                          y: b.y + (e.key === 'ArrowDown' ? 8 : e.key === 'ArrowUp' ? -8 : 0),
                        })
                      }
                    }}
                  >
                    <WidgetView id={i} p={b} />
                  </button>
                )
              })}
          </div>
          <p role="status">
            {!p.enabled
              ? 'Нажмите на значок глаза рядом с названием виджета, чтобы показать его на рабочем столе.'
              : locked
                ? 'Расположение и размеры виджетов заблокированы.'
                : p.centerX
                  ? 'Виджет закреплён по центру. Перемещайте его вверх и вниз мышью или стрелками.'
                  : 'Перетащите виджет мышью или выберите его и двигайте стрелками.'}
          </p>
        </div>
        {p.enabled && (
          <aside className="inspector">
            <h2>{names[id]}</h2>
            {(displays.length > 1 || offline) && (
              <label className="monitor-picker">
                Экран
                <select
                  aria-label="Экран"
                  value={offline ? '' : screen.id}
                  disabled={locked}
                  onChange={(e) => update(id, { monitor: e.target.value })}
                >
                  {offline && <option value="" disabled>Отключён · временно на основном</option>}
                  {displays.map((d) => (
                    <option key={d.id} value={d.id}>
                      Экран {d.number}{d === displays[0] ? ' (основной)' : ''} · {d.width} × {d.height}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="align-actions">
              <button
                className="pill"
                disabled={locked}
                onClick={() => update(id, { x: centerX, y: centerY })}
              >
                <Scan />В центр экрана
              </button>
              <button
                className="pill"
                disabled={locked || p.centerX}
                title="По центру по горизонтали"
                aria-label="По центру по горизонтали"
                onClick={() => update(id, { x: centerX })}
              >
                <AlignCenterVertical />
              </button>
            </div>
            <Toggle
              label="Закрепить по центру"
              on={p.centerX}
              disabled={locked}
              change={(centerX) => update(id, { centerX })}
            />
            <details className="placement">
              <summary>Размер и позиция <ChevronDown size={16} /></summary>
              <div className="geometry">
                {(['x', 'y', 'w', 'h'] as const).map((field, i) => (
                  <label className="row" key={field}>
                    {['Слева', 'Сверху', 'Ширина', 'Высота'][i]}
                    <input
                      key={p[field]}
                      type="number"
                      disabled={locked || (field === 'x' && p.centerX)}
                      defaultValue={p[field]}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.currentTarget.blur()
                      }}
                      onBlur={(e) => {
                        const rect = fit({ ...p, [field]: Number(e.target.value) }, screen)
                        e.target.value = String(rect[field])
                        update(id, rect)
                      }}
                    />
                  </label>
                ))}
              </div>
              <button
                className="pill"
                disabled={locked}
                onClick={() => update(id, { ...fit(defaults(id), displays[0]), monitor: displays[0].id, centerX: false })}
              >
                Вернуть на исходное место
              </button>
            </details>
          </aside>
        )}
      </div>
    </main>
  )
}
function SettingsView() {
  const [on, set] = useState(false)
  const [busy, wait] = useState(false)
  const [dir, path] = useState('')
  useEffect(() => {
    if (!native) return
    void invoke<boolean>('startup').then(set).catch(report)
    void invoke<{ dir: string }>('list_notes')
      .then((v) => path(v.dir))
      .catch(report)
  }, [])
  return (
    <main className="settings">
      <h1>Настройки</h1>
      <section className="inspector">
        <Toggle
          key={String(on) + busy}
          disabled={!native || busy}
          label="Запускать VITRA при входе в Windows"
          on={on}
          change={async (enabled) => {
            wait(true)
            try {
              set(await invoke<boolean>('startup', { enabled }))
            } catch (e) {
              report(e)
            } finally {
              wait(false)
            }
          }}
        />
        <p>
          {native
            ? 'При закрытии окна виджеты остаются на рабочем столе. Чтобы открыть VITRA снова, нажмите значок в трее.'
            : 'В браузере работает только предпросмотр. Системные функции доступны в приложении Windows.'}
        </p>
        <div className="group">
          <h2>Папка заметок</h2>
          <p>{native ? dir : 'В браузере заметки хранятся локально.'}</p>
          {native && (
            <button className="pill" onClick={() => invoke('open_folder').catch(report)}>
              <FolderOpen />
              Открыть папку
            </button>
          )}
        </div>
        <div className="group">
          <div className="row">
            VITRA 0.2.55
            {native && (
              <button
                className="pill"
                onClick={async () => {
                  await afterSave()
                  await invoke('quit')
                }}
              >
                <Power />
                Выйти из VITRA
              </button>
            )}
          </div>
        </div>
      </section>
    </main>
  )
}
function App({ start }: { start: Config }) {
  const state = useConfig(start)
  const [id, choose] = useState<Id>(native && start.music.enabled ? 'music' : 'clock')
  const [section, setSection] = useState<'gallery' | 'desktop' | 'settings'>('gallery')
  const placed = state.config[id].enabled ? id : ids.find((i) => state.config[i].enabled)
  function toggleVisibility(widget: Id) {
    const enabled = !state.config[widget].enabled
    state.update(widget, { enabled })
    if (section === 'desktop' && enabled) choose(widget)
  }
  function navigate(next: Page) {
    if (next === 'desktop' || next === 'settings') {
      setSection(next)
    } else {
      choose(next)
      setSection('gallery')
    }
  }
  const [showPlayer, setPlayer] = useState(location.hash === '#player')
  useEffect(() => {
    const show = () => setPlayer(true)
    window.addEventListener('show-player', show)
    return () => window.removeEventListener('show-player', show)
  }, [])
  const wallpaper = useWallpaper(native && !widgetId && !showPlayer && section !== 'settings')
  if (showPlayer) return <Player {...state} dismiss={() => setPlayer(false)} />
  if (widgetId) return <Floating id={widgetId} {...state} />
  return (
    <AppControls value>
      <div className="app">
        <Navigation
          config={state.config}
          page={section === 'gallery' ? id : section}
          select={navigate}
          toggle={toggleVisibility}
        />
        <WindowControls />
        {section === 'settings' ? (
          <SettingsView />
        ) : section === 'desktop' ? (
          <Desktop id={placed ?? id} select={choose} wallpaper={wallpaper} {...state} />
        ) : (
          <Gallery id={id} wallpaper={wallpaper} {...state} />
        )}
      </div>
    </AppControls>
  )
}
if (widgetId) document.body.classList.add('transparent')
window.addEventListener('failure', (e) => {
  if (document.querySelector('.music-stage')) return
  document.getElementById('issue')?.remove()
  const msg = document.createElement('button')
  msg.id = 'issue'
  msg.role = 'alert'
  msg.textContent = (e as CustomEvent).detail + '  ×'
  msg.onclick = () => msg.remove()
  document.body.appendChild(msg)
})
connect()
  .then((start) => createRoot(document.getElementById('root')!).render(<App start={start} />))
  .catch(report)
