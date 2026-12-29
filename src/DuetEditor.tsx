import {memo, useMemo, useState} from 'react'
import {Check, Plus, RotateCcw} from 'lucide-react'
import {lineAt, type Sheet} from './lyrics'
import {nameKey} from './vocalMetadata'
import {distinct, type Corrections, type Layout} from './vocalLayout'

export const DuetEditor=memo(function DuetEditor({sheet,now,layout,artists,edits,apply}:{
  sheet:Sheet;now:number;layout?:Layout|null;artists:string[];edits:Corrections;apply:(edits:Corrections)=>boolean
}) {
  const lines=useMemo(()=>sheet.lines.flatMap((l,i)=>(l.parts || [l]).flatMap((p,j)=>{
    if (!p.text) return []
    const time=sheet.timed ? Math.floor(l.at/60)+':'+String(Math.floor(l.at%60)).padStart(2,'0') : String(i+1)
    return [{i,j,id:i+':'+j,section:p.section,text:time+'  '+p.text}]
  })),[sheet])
  const [from,start]=useState(()=>{
    const active=sheet.timed ? lineAt(sheet.lines,now) : 0
    return Math.max(0,lines.findIndex(p=>p.i>=active))
  })
  const [to,end]=useState(from)
  const [selection,select]=useState<string[]>()
  const [draft,type]=useState('')
  const [message,tell]=useState('')
  const [confirm,ask]=useState(false)
  const first=lines[from]
  if (!first) return <p>В тексте нет строк для правки.</p>
  const voice=layout?.rows[first.i]?.[first.j]
  const selected=selection || edits[first.id] || voice?.performers || []
  const options=distinct([...artists,...selected])
  const range=lines.slice(from,to+1)
  function change(index:number,last=index) {
    start(index); end(last); select(undefined); type(''); tell(''); ask(false)
  }
  // With a plain LRC the user explicitly chooses an end line. Do not infer a
  // section boundary from pauses, repeated lyrics or the order of artists.
  const begins=(n:number)=>{
    const l=lines[n]
    return !!layout?.rows[l.i]?.[l.j]?.start || !!l.section && l.section!==lines[n-1]?.section
  }
  function section() {
    let a=from,b=from
    if (first.section) {
      while (a>0 && !begins(a) && lines[a-1].section===first.section) a--
      while (b+1<lines.length && !begins(b+1) && lines[b+1].section===first.section) b++
    } else {
      while (a>0 && !begins(a) && lines[a-1].i===lines[a].i-1 &&
        layout?.rows[lines[a-1].i]?.[lines[a-1].j]) a--
      if (!begins(a)) return
      while (b+1<lines.length && !begins(b+1) && lines[b+1].i===lines[b].i+1 &&
        layout?.rows[lines[b+1].i]?.[lines[b+1].j]) b++
    }
    return [a,b]
  }
  const span=section()
  function update(names:string[]) {
    select(distinct(names)); tell(''); ask(false)
  }
  function save(names?:string[]) {
    const next={...edits}
    for (const {id} of range) {
      if (names) next[id]=names
      else delete next[id]
    }
    if (apply(next)) {
      change(from,to)
      tell(names ? 'Сохранено на этом устройстве' : 'Правки сняты')
    }
  }
  const withDraft=distinct([...selected,draft])
  return <div className="duet-editor">
    <label>С какой строки<select value={from} onChange={e=>change(Number(e.target.value))}>
      {lines.map((l,n)=><option key={l.id} value={n}>{l.text}</option>)}
    </select></label>
    <label>По какую строку<select value={to} onChange={e=>change(from,Number(e.target.value))}>
      {lines.slice(from).map((l,n)=><option key={l.id} value={from+n}>{n ? l.text : 'Только эта строка'}</option>)}
    </select></label>
    {span && span[0]!==span[1] && <button onClick={()=>change(span[0],span[1])}>Выбрать весь раздел</button>}
    {(first.text.length>32 || range.length>1) && <p>{first.text}{range.length>1 && <> … {range.at(-1)?.text}</>}</p>}
    <div role="group" aria-label="Исполнители">
      {options.map(n=><button key={n} aria-pressed={selected.includes(n)}
        onClick={()=>update(selected.includes(n) ? selected.filter(x=>x!==n) : [...selected,n])}>{selected.includes(n) && <Check/>}{n}</button>)}
    </div>
    <div className="duet-add">
      <input placeholder="Имя исполнителя" aria-label="Имя исполнителя" value={draft} maxLength={72}
        onChange={e=>{type(e.target.value);tell('')}} onKeyDown={e=>{
          if (e.key==='Enter' && nameKey(draft)) { update(withDraft); type('') }
        }}/>
      <button aria-label="Добавить имя" disabled={!nameKey(draft)} onClick={()=>{update(withDraft);type('')}}><Plus/></button>
    </div>
    <p>Для совместной партии выберите несколько имён.</p>
    <button className="duet-apply" disabled={!withDraft.length || withDraft.length>32}
      onClick={()=>save(withDraft)}><Check/>Применить {range.length>1 ? '('+range.length+')' : ''}</button>
    <button onClick={()=>save([])}>Исполнитель неизвестен</button>
    {range.some(l=>edits[l.id]) && <button onClick={()=>save()}><RotateCcw/>Снять правку</button>}
    {!!Object.keys(edits).length && <button onClick={()=>{
      if (!confirm) { ask(true); return }
      if (apply({})) { change(from);tell('Все правки сняты') }
    }}>{confirm ? 'Подтвердить сброс' : 'Сбросить все правки песни'}</button>}
    <p role="status">{message}</p>
  </div>
})
