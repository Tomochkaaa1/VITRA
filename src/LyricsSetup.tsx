import { memo, useLayoutEffect, useRef, useState } from 'react'
import { Check, Music2, X } from 'lucide-react'
import { lineAt, type LyricsPriority, type Sheet } from './lyrics'
import { LiquidGlass } from './LiquidGlass'
import './lyrics-setup.css'

// Use the silent demo's lines so the preview works before connecting a player.
const sample = ['В окнах гаснет свет', 'Поезд уходит к морю']
const modes = {words:'По словам', lines:'По строкам'} as const
type PreviewSong = {cover?: string; title: string; artist: string; sheet: Sheet; time: number}

function excerpt(song?: PreviewSong) {
  if (!song) return sample
  const {lines, timed} = song.sheet
  if (!lines.length) return [song.title, song.artist].filter(Boolean)
  const start = timed ? Math.max(0, lineAt(lines, song.time)) : 0
  const result: string[] = []
  for (let i = start; i < lines.length && result.length < 2; i++) {
    if (lines[i].text) result.push(lines[i].text)
  }
  for (let i = start - 1; i >= 0 && result.length < 2; i--) {
    if (lines[i].text) result.unshift(lines[i].text)
  }
  return result
}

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

  return <LiquidGlass as="dialog" surface="panel" ref={dialog} className="sync-setup" data-mode={mode}
    aria-labelledby="sync-title" aria-describedby="sync-hint"
    onClick={e => { if (e.target === e.currentTarget) finish(initial) }}
    onCancel={e => { e.preventDefault(); finish(initial) }}>
    <LyricsChoices mode={mode} select={select} submit={() => finish(mode)} cancel={() => finish(initial)}/>
  </LiquidGlass>
})

export const LyricsChoices = memo(function LyricsChoices({mode, select, submit, cancel, song}: {
  mode: LyricsPriority; select: (value: LyricsPriority) => void; submit: () => void; cancel?: () => void
  song?: PreviewSong
}) {
  const lines = excerpt(song)
  return <form onSubmit={e => { e.preventDefault(); submit() }}>
      {cancel && <LiquidGlass as="button" surface="control" type="button" className="sync-close" aria-label="Закрыть без изменений"
        onClick={cancel}><X size={18}/></LiquidGlass>}
      <div className="sync-preview" aria-hidden="true">
        <div className="sync-album">
          <div className="sync-disc"><i key={mode}/></div>
          <div className="sync-jacket">{song?.cover
            ? <img src={song.cover} alt="" draggable={false}/>
            : <Music2 strokeWidth={1.6}/>}</div>
        </div>
        <div className="sync-example" key={mode + lines.join('\n')}>
          {lines.map((line, i) => {
            const words = line.slice(0, 120).trim().split(/\s+/)
            return <div key={i} dir="auto">
              {words.map((word, j) => <span key={j} style={{animationDelay:
                (i * 1.86 + j * 1.14 / Math.max(1, words.length - 1)) + 's'}}>{j > 0 && ' '}{word}</span>)}
            </div>
          })}
        </div>
      </div>
      <div className="sync-settings">
        <h2 id="sync-title">Как подсвечивать текст?</h2>
        <p id="sync-hint">Сначала поищем выбранный вариант. Если его нет, покажем другой.</p>
        <div className="sync-options" role="radiogroup" aria-label="Приоритет поиска">
          <LiquidGlass as="i" surface="lens" aria-hidden="true"/>
          {(['words','lines'] as const).map(value => <label key={value}>
            <input type="radio" name="sync" value={value} checked={value === mode} onChange={() => select(value)}/>
            <Check size={16} strokeWidth={2.3} aria-hidden="true"/>{modes[value]}
          </label>)}
        </div>
        <LiquidGlass as="button" surface="control" className="sync-save" type="submit">{cancel ? 'Готово' : 'Продолжить'}</LiquidGlass>
      </div>
    </form>
})
