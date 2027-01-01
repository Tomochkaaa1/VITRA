import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronRight, LoaderCircle, Search, X } from 'lucide-react'
import { LiquidGlass } from './LiquidGlass'
import { fetchPlain, findRecordings, normalizeSong, readRecording, timing, type LyricsPriority, type Recording, type Song } from './lyrics'
import type { Choice } from './SongText'

const clock = (s: number) => !s ? '' : Math.floor(s/60) + ':' + String(Math.floor(s%60)).padStart(2,'0')
const kind = ['', 'Без меток', 'По строкам', 'По словам']

export function LyricsPicker({song, priority, pick, close: dismiss}: {
  song: Song; priority: LyricsPriority; pick: (item: Choice) => void; close: () => void
}) {
  const [initial] = useState(() => normalizeSong(song))
  const [title, setTitle] = useState(initial.title)
  const [artist, setArtist] = useState(initial.artist)
  const [matches, results] = useState<Recording[]>([])
  const [busy, working] = useState('')
  const [message, notify] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const active = useRef<AbortController | null>(null)
  useLayoutEffect(() => {
    const box = dialog.current!
    box.showModal()
    box.querySelector('input')?.select()
    return () => { active.current?.abort(); active.current = null; box.close() }
  }, [])

  const canSearch = !!(title.trim() || artist.trim())
  const canGetText = !!(title.trim() && artist.trim())

  function close() {
    active.current?.abort()
    active.current = null
    dismiss()
  }
  function edit() {
    active.current?.abort()
    active.current = null
    working('')
    notify('')
    results([])
  }
  async function run(action: 'find' | 'plain' | Recording) {
    if (active.current || !canSearch || (action === 'plain' && !canGetText)) return
    const api = action === 'plain' ? 'lyrics.ovh' : 'LRCLIB'
    const ctl = new AbortController()
    active.current = ctl
    const stop = setTimeout(() => ctl.abort(), action === 'plain' ? 25000 : 14000)
    working(action === 'find' ? 'Ищем в LRCLIB…' : 'Загружаем текст с ' + api + '…')
    notify('')
    try {
      if (action === 'find') {
        results([])
        const target = {...initial, title:title.trim(), artist:artist.trim()}
        const list = await findRecordings(target, ctl.signal, priority)
        if (ctl.signal.aborted || dialog.current?.inert) return
        results(list)
        if (!list.length) notify('В LRCLIB ничего не нашлось. Проверьте название песни и исполнителя.')
      } else {
        const plain = action === 'plain'
        const {text,recording} = plain ? {text:await fetchPlain(artist,title,ctl.signal), recording:undefined}
          : await readRecording(action,ctl.signal)
        if (ctl.signal.aborted || dialog.current?.inert) return
        if (!text) { notify('У этой записи нет текста. Выберите другую версию.'); return }
        pick({text, recording, source:api, title:plain ? title.trim() : action.trackName, artist:plain ? artist.trim() : action.artistName})
        close()
      }
    } catch (e) {
      if (active.current !== ctl) return
      notify(ctl.signal.aborted ? 'Сайт долго не отвечает. Повторите поиск позже.' :
        e instanceof Error && e.message.includes(api) ? e.message : 'Не удалось получить текст с ' + api)
    } finally {
      clearTimeout(stop)
      if (active.current === ctl) { active.current = null; working('') }
    }
  }

  return <LiquidGlass as="dialog" surface="panel" className="lyrics-picker" ref={dialog} aria-labelledby="finder-title" onCancel={e => { e.preventDefault(); close() }}
    onClick={e => { if (e.target === e.currentTarget) close() }}>
    <div className="picker-body">
      <div className="picker-head">
        <h2 id="finder-title">Найти текст</h2>
        <LiquidGlass as="button" surface="control" aria-label="Закрыть поиск" onClick={close}><X size={19}/></LiquidGlass>
      </div>
      <form className="picker-form" onSubmit={e => { e.preventDefault(); void run('find') }}>
        <label>Песня<input value={title} placeholder="Abracadabra" spellCheck={false} autoComplete="off"
          maxLength={300} onChange={e => { edit(); setTitle(e.target.value) }}/></label>
        <label>Исполнитель<input value={artist} placeholder="Lady Gaga" spellCheck={false} autoComplete="off"
          maxLength={300} onChange={e => { edit(); setArtist(e.target.value) }}/></label>
        <LiquidGlass as="button" surface="control" type="submit" disabled={!!busy || !canSearch}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-full border px-5 text-sm">
          <Search size={16}/>Найти
        </LiquidGlass>
      </form>
      <LiquidGlass as="div" surface="control" className="picker-status" role="status" data-active={!!(busy || message)}>
        {busy && <LoaderCircle size={16} className="spin"/>}
        {busy || message || (matches.length ? 'Выберите версию из LRCLIB' : 'Поиск в LRCLIB по названию песни или исполнителю.')}
      </LiquidGlass>
      {!!matches.length && <div className="picker-results" aria-label="Версии песни">
        {matches.map((r,i) => <LiquidGlass as="button" surface="option" key={r.id || i} disabled={!!busy} onClick={() => void run(r)}>
          <span className="result-name"><strong title={r.trackName}>{r.trackName}</strong>
            <small>{[r.artistName,r.albumName].filter(Boolean).join(' · ')}</small></span>
          <span className="result-sync" data-level={timing(r)}>{kind[timing(r)]}</span>
          <span className="result-length">{clock(r.duration)}</span>
          <ChevronRight size={17} aria-hidden="true"/>
        </LiquidGlass>)}
      </div>}
      <div className="picker-alternate">
        <span>Без синхронизации</span>
        <LiquidGlass as="button" surface="control" disabled={!!busy || !canGetText} title="Укажите песню и исполнителя для запроса на lyrics.ovh"
          onClick={() => void run('plain')}>Текст с lyrics.ovh <ChevronRight size={16}/></LiquidGlass>
      </div>
    </div>
  </LiquidGlass>
}
