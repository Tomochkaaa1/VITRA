import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import {
  LayoutGrid,
  AlignCenterVertical,
  Scan,
  Monitor,
  Settings,
  Clock3,
  MemoryStick,
  Music2,
  Wifi,
  StickyNote,
  Image as ImageIcon,
  Check,
  Expand,
  Shrink,
  ChevronDown,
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
import { Editor, Inspector, Toggle } from './Controls'
import { Player, MusicOptions } from './Music'
import '@fontsource-variable/manrope/index.css'

import './font.css'
import './styles.css'
import './music.css'
import './liquid-glass.css'

const icons = { clock: Clock3, memory: MemoryStick, network: Wifi, notes: StickyNote, music: Music2 }
const tabs = ['Галерея', 'Рабочий стол', 'Настройки']
const panels = [LayoutGrid, Monitor, Settings]
const backgrounds = ['Альпы', 'Сумерки', 'Графит', ...(native ? ['Обои Windows'] : [])]
function Header({ page, select }: { page: number; select: (n: number) => void }) {
  const windowHandle = native ? getCurrentWindow() : null
  return (
    <header data-tauri-drag-region>
      <div className="brand" data-tauri-drag-region>
        <img draggable="false" alt="" src="/vitra.svg" />
        VITRA
      </div>
      <nav>
        {panels.map((Icon, i) => (
          <button key={i} aria-pressed={i === page} onClick={() => select(i)}>
            <Icon />
            {tabs[i]}
          </button>
        ))}
      </nav>
      {windowHandle ? (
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
      ) : (
        <div />
      )}
    </header>
  )
}
function Background({
  wall,
  children,
  className = '',
}: {
  wall: number
  children: ReactNode
  className?: string
}) {
  const src = useWallpaper(wall === 3)
  return (
    <div
      className={'scenery wall' + wall + ' ' + className}
      style={wall === 3 && src ? { backgroundImage: 'url(' + src + ')' } : {}}
    >
      {children}
    </div>
  )
}
function Preview({ id, p, wall, update }: { id: Id; p: Widget; wall: number; update: Update }) {
  const [big, expand] = useState(false)
  const [open, menu] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const full = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (open) {
          menu(false)
          button.current?.focus()
        } else {
          expand(false)
          full.current?.focus()
        }
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open])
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
  return (
    <div className={'preview' + (big ? ' full' : '')}>
      <Background wall={wall}>
        <div className="framing" style={style}>
          <WidgetView key={wall + id} id={id} p={p} preview />
        </div>
        <div
          className="background"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) menu(false)
          }}
        >
          <button ref={button} className="over" aria-expanded={open} onClick={() => menu(!open)}>
            <ImageIcon size={17} />
            Фон
            <ChevronDown size={14} />
          </button>
          {open && (
            <div className="popup">
              {backgrounds.map((name, i) => (
                <button
                  key={i}
                  onClick={() => {
                    update('general', { wall: i })
                    menu(false)
                    button.current?.focus()
                  }}
                >
                  {name}
                  {i === wall && <Check size={16} />}
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          ref={full}
          className="over expand"
          aria-label={big ? 'Свернуть просмотр' : 'Развернуть просмотр'}
          onClick={() => expand(!big)}
        >
          {big ? <Shrink /> : <Expand />}
        </button>
      </Background>
    </div>
  )
}
function Gallery({
  id,
  select,
  config,
  update,
}: {
  id: Id
  select: (id: Id) => void
  config: Config
  update: Update
}) {
  const p = config[id]
  const edit = (changes: Partial<Widget>) => update(id, changes)
  return (
    <main className="gallery">
      <div className="toolbar row">
        <div className="types">
          {ids.map((k) => {
            const Icon = icons[k]
            return (
              <button key={k} onClick={() => select(k)} aria-pressed={id === k}>
                <Icon />
                {names[k]}
              </button>
            )
          })}
        </div>
        <Toggle label="На рабочем столе" on={p.enabled} change={(enabled) => edit({ enabled })} />
      </div>
      <div className="workspace">
        <section className="showcase">
          <Preview id={id} p={p} wall={config.wall} update={update} />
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
                    <div className={'sample sample-' + face}>
                      <Clock mini p={{ ...p, face }} />
                      {p.face === face && (
                        <i>
                          <Check size={13} strokeWidth={3} />
                        </i>
                      )}
                    </div>
                    {face}
                  </button>
                ))}
              </div>
              <div className="clock-settings">
                {p.face !== 'Prism' && (
                  <Toggle label="Показывать дату" on={p.date} change={(date) => edit({ date })} />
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
            <Editor file={p.file} edit={edit} />
          ) : (
            <div className="clock-settings">
              <Toggle label="График за минуту" on={p.graph} change={(graph) => edit({ graph })} />
              <span>
                {id === 'memory' ? 'Физическая память' : 'Загрузка и отдача по физическим адаптерам'}
              </span>
            </div>
          )}
        </section>
        <Inspector display={displayFor(config.displays, p.monitor)} key={id} id={id} p={p} edit={edit} locked={config.locked} />
      </div>
    </main>
  )
}
function Desktop({ config, update }: { config: Config; update: Update }) {
  const [id, select] = useState<Id>(() => ids.find((i) => config[i].enabled) || 'clock')
  const p = config[id]
  const locked = config.locked
  const grab = useRef({ x: 0, y: 0, w: 0, h: 0 })
  const displays = config.displays
  const screen = displayFor(displays, p.monitor)
  const offline = p.monitor && p.monitor !== screen.id
  const wallpaper = useWallpaper(native)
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
                className={'scenery monitor wall' + (native ? 3 : config.wall)}
                data-selected={screen === d}
                style={{
                  ...position(d.x, d.y, d.width, d.height),
                  backgroundImage: wallpaper ? 'url(' + wallpaper + ')' : undefined,
                }}
              >
                {displays.length > 1 && <span className="monitor-number">{d.number}</span>}
                {screen === d && p.centerX && <div className="axis" aria-hidden="true" />}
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
          <p>
            {locked
              ? 'Размеры и позиции зафиксированы.'
              : displays.length > 1
                ? p.centerX
                  ? 'Перетащите виджет на другой экран. Он останется по центру выбранного экрана.'
                  : 'Перетащите виджет на другой экран здесь или на рабочем столе Windows.'
              : p.centerX
                ? 'Центр закреплён. Перетаскивайте виджет вверх и вниз или используйте клавиши ↑ и ↓.'
                : 'Перетащите виджет здесь или на рабочем столе Windows. Чтобы изменить размер, потяните за правый нижний угол.'}
          </p>
        </div>
        <aside className="inspector">
          <h2>Виджеты</h2>
          <div className="group widget-list">
            {ids.map((i) => (
              <Toggle
                key={i}
                label={names[i]}
                on={config[i].enabled}
                change={(enabled) => {
                  select(i)
                  update(i, { enabled })
                }}
              />
            ))}
          </div>
          <div className="group">
            <select aria-label="Виджет" value={id} onChange={(e) => select(e.target.value as Id)}>
              {ids.map((i) => (
                <option key={i} value={i}>
                  {names[i]}
                </option>
              ))}
            </select>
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
              label="Только вверх и вниз"
              on={p.centerX}
              disabled={locked}
              change={(centerX) => update(id, { centerX })}
            />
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
          </div>
        </aside>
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
            ? 'При закрытии окна виджеты остаются на рабочем столе. Откройте клиент значком VITRA в трее.'
            : 'В браузере работает только предпросмотр. Системные функции доступны в приложении Windows.'}
        </p>
        <div className="group">
          <h2>Заметки Markdown</h2>
          <p>{dir || 'В браузере заметки хранятся локально.'}</p>
          {native && (
            <button className="pill" onClick={() => invoke('open_folder').catch(report)}>
              <FolderOpen />
              Открыть папку
            </button>
          )}
        </div>
        <div className="group">
          <div className="row">
            VITRA 0.2.38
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
  const [page, select] = useState(0)
  const [id, choose] = useState<Id>(native && start.music.enabled ? 'music' : 'clock')
  const [showPlayer, setPlayer] = useState(location.hash === '#player')
  useEffect(() => {
    const show = () => setPlayer(true)
    window.addEventListener('show-player', show)
    return () => window.removeEventListener('show-player', show)
  }, [])
  if (showPlayer) return <Player {...state} dismiss={() => setPlayer(false)} />
  if (widgetId) return <Floating id={widgetId} {...state} />
  return (
    <div className="app">
      <Header page={page} select={select} />
      {page === 0 ? (
        <Gallery id={id} select={choose} {...state} />
      ) : page === 1 ? (
        <Desktop {...state} />
      ) : (
        <SettingsView />
      )}
    </div>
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
