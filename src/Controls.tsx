import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, FolderOpen, Plus, RotateCcw } from 'lucide-react'
import { invoke } from '@tauri-apps/api/core'
import { Switch } from './components/liquid-glass/controls/Switch'
import { RangeSlider } from './components/liquid-glass/controls/RangeSlider'
import { bounds, defaults, type Display, fontsFor, native, readNote, report, type Id, type Widget } from './model'

export const AppControls = createContext(false)
const lavender = '#a38aff'
const webgl = !!document.createElement('canvas').getContext('webgl2')
export function preparePlayerSwitches() {
  if (!webgl || document.documentElement.dataset.glassRenderer === 'css' || !window.requestIdleCallback) return
  const idle = requestIdleCallback(() => {
    void import('./components/liquid-glass/controls/glass/runtime')
      .then(({getGlassRuntime}) => getGlassRuntime()).catch(() => {})
  })
  return () => cancelIdleCallback(idle)
}
type Edit = (patch: Partial<Widget>) => void
export function Toggle({
  label,
  on,
  change,
  disabled = false,
}: {
  label: string
  on: boolean
  change: (b: boolean) => void
  disabled?: boolean
}) {
  const app = useContext(AppControls)
  return (
    <div className="toggle">
      {!app && webgl ? (
        <Switch
          label={label}
          checked={on}
          color={lavender}
          size="sm"
          labelSide="left"
          disabled={disabled}
          onChange={change}
        />
      ) : (
        <label>
          {app ? <span>{label}</span> : label}
          <input
            type="checkbox"
            role="switch"
            checked={on}
            disabled={disabled}
            onChange={(e) => change(e.target.checked)}
          />
        </label>
      )}
    </div>
  )
}
export function Slider({
  label,
  value,
  color = lavender,
  min = 0,
  max = 100,
  unit = '%',
  change,
}: {
  label: string
  value: number
  color?: string
  min?: number
  max?: number
  unit?: string
  change: (n: number) => void
}) {
  const app = useContext(AppControls)
  return (
    <div className="slider">
      <output>
        {value}
        {unit}
      </output>
      {!app && webgl ? (
        <RangeSlider
          label={label}
          value={value}
          min={min}
          max={max}
          color={color}
          size="sm"
          startIcon="none"
          endIcon="none"
          showValue={false}
          onChange={change}
        />
      ) : (
        <label>
          {label}
          <input
            type="range"
            min={min}
            max={max}
            value={value}
            aria-valuetext={value + unit}
            style={app ? { backgroundSize: ((value - min) / Math.max(1, max - min)) * 100 + '% 4px, 100% 4px' } : undefined}
            onChange={(e) => change(+e.target.value)}
          />
        </label>
      )}
    </div>
  )
}
const colors = ['#ffffff', '#a9adb2', '#90ccff', '#89ebce', '#ffdc99', '#ffa6bd']
export function Inspector({ id, p, edit, locked, display }: { display: Display; id: Id; p: Widget; edit: Edit; locked: boolean }) {
  const original = defaults(id)
  const prism = id === 'clock' && p.face === 'Prism'
  const scale = Math.round((100 * p.w) / original.w)
  const [reset, setReset] = useState(false)
  const timer = useRef<number>(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <aside className="inspector">
      <div className="row">
        <h2>Оформление</h2>
        <button
          className="icon-btn"
          title="Сбросить оформление"
          aria-label="Сбросить оформление"
          onClick={() => {
            const { panel, transparency, blur, glass, color, font, w, h } = original
            if (prism)
              edit({
                prismBlur: original.prismBlur,
                prismRim: original.prismRim,
                prismTransparency: original.prismTransparency,
                color: original.color,
                ...(locked ? {} : { h: Math.round(p.w * 1.005) }),
              })
            else edit({
              panel, transparency, blur, glass, color, font,
              ...(id === 'clock' ? { face: original.face, digitHeight: original.digitHeight } : {}),
              ...(locked ? {} : { w, h }),
            })
            setReset(true)
            clearTimeout(timer.current)
            timer.current = window.setTimeout(() => setReset(false), 1150)
          }}
        >
          {reset ? <Check /> : <RotateCcw />}
          <span>{reset ? 'Сброшено' : 'Сбросить'}</span>
        </button>
      </div>
      {prism ? (
        <div className="group prism-controls">
          {locked ? (
            <span>Чтобы изменить длину и ширину, разблокируйте расположение на вкладке «Рабочий стол».</span>
          ) : (
            <>
              <Slider
                label="Длина цифр"
                min={94}
                max={bounds(display).height}
                value={p.h}
                unit=" px"
                change={(h) => edit({ h })}
              />
              <Slider
                label="Ширина часов"
                min={164}
                max={Math.max(p.w, Math.min(1100, bounds(display).width))}
                value={p.w}
                unit=" px"
                change={(w) => edit({ w })}
              />
              <button className="pill" onClick={() => edit({ h: Math.round(p.w * 1.005) })}>
                Вернуть пропорции Prism
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="group">
          {locked ? (
            <span>Размер заблокирован в разделе «Рабочий стол».</span>
          ) : (
            <Slider
              label="Размер виджета"
              value={scale}
              min={Math.ceil(16400 / original.w)}
              max={Math.max(scale, 180)}
              change={(v) =>
                edit({ w: (original.w * v) / 100, h: (p.h * original.w * v) / 100 / p.w })
              }
            />
          )}
        </div>
      )}
      <div className="group">
        <div>Цвет текста</div>
        <div className="colors">
          {colors.map((c, i) => (
            <button
              key={c}
              aria-label={['Белый', 'Серый', 'Голубой', 'Мятный', 'Персиковый', 'Розовый'][i]}
              aria-pressed={p.color === c}
              style={{ background: c }}
              onClick={() => edit({ color: c })}
            >
              {p.color === c && <Check size={15} strokeWidth={3} />}
            </button>
          ))}
          <label
            className="spectrum"
            title="Свой цвет"
            style={colors.includes(p.color) ? undefined : { background: p.color }}
          >
            <Plus size={15} />
            <input
              aria-label="Свой цвет"
              type="color"
              value={p.color}
              onChange={(e) => edit({ color: e.target.value })}
            />
          </label>
        </div>
        {id === 'clock' && p.face === 'Stretch' && (
          <Slider
            label="Высота цифр"
            min={45}
            value={p.digitHeight}
            change={(digitHeight) => edit({ digitHeight })}
          />
        )}
        {!prism && !(id === 'clock' && p.face === 'Stretch' && !p.date) && (
          <label className="font">
            {id === 'clock' && p.face === 'Stretch' ? 'Шрифт даты' : 'Шрифт'}
            <span>
              <select value={p.font} onChange={(e) => edit({ font: e.target.value })}>
                {fontsFor(id).map((f) => (
                  <option key={f} value={f}>{f === 'Manrope Variable' ? 'Manrope' : f}</option>
                ))}
              </select>
              <ChevronDown size={16} />
            </span>
          </label>
        )}
      </div>
      <div className="group glass-settings">
        {!prism && <Toggle label="Стеклянная подложка" on={p.panel} change={(panel) => edit({ panel })} />}
        {(prism || p.panel) && (
          <>
            <Slider
              label="Прозрачность"
              max={prism ? 95 : 100}
              value={prism ? p.prismTransparency : p.transparency}
              change={(v) => edit(prism ? { prismTransparency: v } : { transparency: v })}
            />
            <details
              className="glass-options"
              onToggle={({ currentTarget }) => {
                if (currentTarget.open) currentTarget.scrollIntoView({ block: 'nearest' })
              }}
            >
              <summary>Настройки стекла <ChevronDown size={16} /></summary>
              <Slider
                label="Размытие"
                max={prism ? 24 : 40}
                unit=" px"
                value={prism ? p.prismBlur : p.blur}
                change={(v) => edit(prism ? { prismBlur: v } : { blur: v })}
              />
              {prism ? (
                <Slider label="Блики" value={p.prismRim} change={(prismRim) => edit({ prismRim })} />
              ) : (
                <Slider label="Интенсивность стекла" value={p.glass} change={(glass) => edit({ glass })} />
              )}
            </details>
          </>
        )}
      </div>
    </aside>
  )
}

export function Editor({ file, edit, preview }: {
  file: string
  edit: Edit
  preview: (draft?: string) => ReactNode
}) {
  const [files, list] = useState<string[]>([])
  const [base, setBase] = useState('')
  const [draft, setDraft] = useState('')
  const [name, rename] = useState('')
  const [adding, add] = useState(false)
  const [busy, wait] = useState(true)
  const [ready, setReady] = useState(false)
  const [restored, restore] = useState(false)
  const [saved, mark] = useState(false)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  function refresh() {
    return (
      native
        ? invoke<{ files: string[] }>('list_notes')
        : Promise.resolve({
            files: [
              ...new Set([
                'Заметки.md',
                ...Object.keys(localStorage)
                  .filter((k) => k.startsWith('md:'))
                  .map((k) => k.slice(3)),
              ]),
            ],
          })
    ).then(({ files }) => {
      list(files)
      return files
    })
  }
  async function load(next: string, recover = true) {
    wait(true)
    try {
      const data = await readNote(next)
      const cached = recover && localStorage.getItem('draft:' + next)
      const backup = cached ? JSON.parse(cached) : null
      setBase(backup?.base ?? data)
      setDraft(backup?.draft ?? data)
      mark(false)
      add(backup?.adding ?? false)
      rename(backup?.name ?? '')
      restore(!!backup)
      setError(backup && backup.base !== data ? 'Файл изменился после создания черновика.' : '')
      setReady(true)
      if (next !== file) edit({ file: next })
    } catch (e) {
      setError(String(e))
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    void refresh()
      .then((f) => load(f.includes(file) ? file : f[0]))
      .catch((e) => {
        wait(false)
        setError(String(e))
      })
  }, [])
  useEffect(() => {
    if (!ready || busy) return
    try {
      if (draft !== base || adding)
        localStorage.setItem('draft:' + file, JSON.stringify({ base, draft, adding, name }))
      else localStorage.removeItem('draft:' + file)
    } catch {
      setError('Не удалось сохранить черновик. Сохраните изменения в файл.')
    }
  }, [draft, base, file, ready, busy, adding, name])
  useEffect(() => {
    function focus() {
      void refresh().catch(report)
      if (!adding && base === draft && !busy) void load(file)
    }
    window.addEventListener('focus', focus)
    return () => window.removeEventListener('focus', focus)
  })
  async function save() {
    const next = adding ? name.trim().replace(/\.md$/i, '') + '.md' : file
    if (adding && (next === '.md' || files.includes(next))) return setError('Укажите новое имя файла')
    wait(true)
    try {
      if (native) await invoke('write_note', { file: next, content: draft, base: adding ? null : base })
      else localStorage.setItem('md:' + next, draft)
      localStorage.removeItem('draft:' + file)
      setBase(draft)
      mark(true)
      add(false)
      restore(false)
      setError('')
      edit({ file: next })
      await refresh()
    } catch (e) {
      setError(String(e))
    } finally {
      wait(false)
    }
  }
  const editor = (
    <div className="editor">
      <div className="row">
        {adding ? (
          <input
            ref={input}
            placeholder="Имя файла"
            aria-label="Имя файла"
            value={name}
            onChange={(e) => rename(e.target.value)}
          />
        ) : (
          <select
            aria-label="Файл заметки"
            disabled={draft !== base || busy}
            value={file}
            onChange={(e) => void load(e.target.value)}
          >
            {files.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        )}
        {native && (
          <button title="Открыть папку" onClick={() => void invoke('open_folder').catch(report)}>
            <FolderOpen />
          </button>
        )}
        <button
          disabled={busy}
          onClick={() => {
            if (adding) {
              add(false)
              if (!draft) setDraft(base)
            } else {
              add(true)
              rename('')
              if (draft === base) setDraft('')
              setTimeout(() => input.current?.focus(), 0)
            }
          }}
        >
          {adding ? 'Отмена' : draft === base ? 'Новый файл' : 'Сохранить как'}
        </button>
        <button className="primary" disabled={busy || (!adding && draft === base)} onClick={save}>
          {saved && base === draft && !adding ? 'Сохранено' : 'Сохранить'}
        </button>
      </div>
      <textarea
        aria-label="Текст Markdown"
        placeholder="Напишите заметку в Markdown…"
        value={draft}
        disabled={busy}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.ctrlKey && e.key === 's') {
            e.preventDefault()
            void save()
          }
        }}
      />
      {(error || restored) && (
        <div role="alert">
          {error || 'Восстановлен черновик.'}{' '}
          <button onClick={() => load(file, false)}>Отменить правки и перечитать</button>
        </div>
      )}
    </div>
  )
  return (
    <>
      {preview(adding || draft !== base ? draft : undefined)}
      {editor}
    </>
  )
}
