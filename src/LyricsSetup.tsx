import { memo, useLayoutEffect, useRef, useState } from 'react'
import { Check, Music2, X } from 'lucide-react'
import type { LyricsPriority } from './lyrics'
import './lyrics-setup.css'

// Use the silent demo's lines so the preview works before connecting a player.
const sample = ['В окнах гаснет свет', 'Поезд уходит к морю']
const modes = {words:'По словам', lines:'По строкам'} as const

export const LyricsSetup = memo(function LyricsSetup({ initial, finish }: {
  initial: LyricsPriority; finish: (value: LyricsPriority) => void
}) {
  const [mode, select] = useState(initial)
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const node = dialog.current!
    node.showModal()
    node.querySelector<HTMLInputElement>('input:checked')?.focus({preventScroll:true})
    return () => node.close()
  }, [])

  return <dialog ref={dialog} className="sync-setup" data-glass-skip="" data-mode={mode}
    aria-labelledby="sync-title" aria-describedby="sync-hint"
    onCancel={e => { e.preventDefault(); finish(initial) }}>
    <form onSubmit={e => { e.preventDefault(); finish(mode) }}>
      <button type="button" className="sync-close" aria-label="Закрыть без изменений"
        onClick={() => finish(initial)}><X size={18}/></button>
      <div className="sync-preview" aria-hidden="true">
        <div className="sync-album">
          <div className="sync-disc"><i key={mode}/></div>
          <div className="sync-jacket"><Music2 strokeWidth={1.6}/></div>
        </div>
        <div className="sync-example" key={mode}>
          {sample.map(line => <div key={line}>
            {line.split(' ').map(word => <span key={word}>{word}</span>)}
          </div>)}
        </div>
      </div>
      <div className="sync-settings">
        <h2 id="sync-title">Как подсвечивать текст?</h2>
        <p id="sync-hint">Сначала поищем выбранный вариант. Если его нет, покажем другой.</p>
        <div className="sync-options" role="radiogroup" aria-label="Приоритет поиска">
          {(['words','lines'] as const).map(value => <label key={value}>
            <input type="radio" name="sync" value={value} checked={value === mode} onChange={() => select(value)}/>
            <Check size={16} strokeWidth={2.3} aria-hidden="true"/>{modes[value]}
          </label>)}
        </div>
        <button className="sync-save" type="submit">Готово</button>
      </div>
    </form>
  </dialog>
})
