import type {Sheet} from './lyrics.ts'
import {nameKey} from './vocalMetadata.ts'

export type Attribution = {state:'single_performer'|'multiple_performers'|'unknown'; performers:string[]; score:number}
export type Voice = Attribution & {
  side?:'left'|'right'|'center'; name?:string; backing?:boolean; start?:boolean
  echo?:{start:number; voice:Voice}
}
export type Layout = {
  rows:(Voice|null)[][]; attribution:Attribution[]; multiple:boolean; source:string; order:string[]; conflicts?:boolean[][]
}
// An empty selection is an explicit "unknown". Absence means use the source.
export type Corrections = Record<string,string[]>
export function distinct(names:string[]) {
  const values=new Map<string,string>()
  for (const n of names) if (nameKey(n) && !values.has(nameKey(n))) values.set(nameKey(n),n.trim())
  return [...values.values()]
}
export function readCorrections(raw:string,sheet:Sheet):Corrections {
  const values:Corrections={}
  try {
    for (const [id,names] of Object.entries(JSON.parse(raw))) {
      if (!/^\d{1,4}:\d{1,4}$/.test(id) || !Array.isArray(names) || names.length>32 ||
          !names.every(n=>typeof n==='string' && n.length<=72 && nameKey(n))) continue
      const [i,j]=id.split(':').map(Number), line=sheet.lines[i]
      if (line && (line.parts || [line])[j]?.text) values[id]=distinct(names)
    }
  } catch { /* Missing or corrupt manual data must not replace the source. */ }
  return values
}
function summarize(row:(Voice|null)[]):Attribution {
  const parts=row.flatMap(v=>v?.echo ? [v,v.echo.voice] : [v])
  const performers=distinct(parts.flatMap(v=>v?.performers || []))
  const multiple=performers.length>1 || parts.some(v=>v?.state==='multiple_performers')
  if (!multiple && (!performers.length || parts.some(v=>!v || v.state==='unknown')))
    return {state:'unknown',performers:[],score:0}
  return {state:multiple ? 'multiple_performers':'single_performer',performers,
    score:Math.min(...parts.filter(v=>v?.score).map(v=>v!.score),100)}
}

// Recompute display labels only after assembling all sources. No input row,
// text or timestamp is modified. Only actual singers take up a side.
export function present(rows:Layout['rows'],preferred:string[],source:string,fixed=false):Layout {
  const sung=distinct(rows.flatMap(row=>row.flatMap(v=>[...v?.performers || [],...v?.echo?.voice.performers || []])))
  const ids=new Set(sung.map(nameKey))
  const order=distinct([...preferred.filter(n=>ids.has(nameKey(n))),...sung])
  const positions=fixed ? distinct([...preferred,...order]) : order
  const sides=new Map(positions.map((n,i)=>[nameKey(n),i%2===0 ? 'left' as const : 'right' as const]))
  let previous=''
  function decorate(v:Voice|null):Voice|null {
    if (!v) { previous=''; return null }
    const joint=v.state==='multiple_performers'
    const label=v.performers.join(' & ') || (joint ? 'Вместе' : '')
    const name=label && (v.start || label!==previous) ? label : undefined
    if (!v.backing) previous=label
    const side=joint ? 'center' : label ? sides.get(nameKey(label)) : undefined
    const echo=v.echo && {start:v.echo.start,voice:decorate(v.echo.voice)!}
    return {...v,side,name,echo}
  }
  return {source,rows:rows.map(row=>row.map(decorate)),order,multiple:order.length>2,attribution:rows.map(summarize)}
}

export function corrected(sheet:Sheet,base:Layout|null,preferred:string[],edits:Corrections) {
  if (!Object.keys(edits).length) return base
  const rows=sheet.lines.map((l,i)=>(l.parts || [l]).map((_,j):Voice|null=>{
    const names=edits[i+':'+j], original=base?.rows[i][j]
    if (!names) return original || null
    if (!names.length) return null
    return {performers:names,score:100,state:names.length>1 ? 'multiple_performers':'single_performer',
      backing:original?.backing,start:original?.start}
  }))
  if (!rows.some(row=>row.some(Boolean))) return null
  return present(rows,[...base?.order || [],...preferred],'Ваши правки',true)
}
export function hasDialogue(layout:Layout | null) {
  const lead=layout?.rows.flatMap(row=>row.flatMap(v=>[v,v?.echo?.voice]).filter(v=>v && !v.backing)) || []
  return distinct(lead.flatMap(v=>v?.performers || [])).length>=2 || lead.some(v=>v?.state==='multiple_performers')
}
export function usable(plan:Layout|null) {
  return hasDialogue(plan)
}
function signature(v:Voice):string {
  return JSON.stringify([v.state,v.performers.map(nameKey).sort(),!!v.backing,
    v.echo && [v.echo.start,signature(v.echo.voice)]])
}

// Combine complementary explicit evidence from independent transcripts.
// Conflicting labels are withheld, even when one file has more annotated rows.
export function combine(plans:Layout[],preferred:string[],partial=false):Layout|null {
  if (!plans.length) return null
  const sources=new Set<string>()
  const conflicts=plans[0].rows.map(row=>row.map(()=>false))
  const rows=plans[0].rows.map((row,i)=>row.map((_,j)=>{
    // Preserve a withheld part through later merge stages. An additional
    // reference must not erase a known contradiction simply by arriving last.
    if (plans.some(p=>p.conflicts?.[i]?.[j])) { conflicts[i][j]=true; return null }
    const matches=plans.filter(p=>p.rows[i][j]).sort((a,b)=>b.rows[i][j]!.score-a.rows[i][j]!.score)
    if (!matches.length) return null
    const best=matches[0].rows[i][j]!
    if (matches.some(p=>signature(p.rows[i][j]!)!==signature(best))) { conflicts[i][j]=true; return null }
    sources.add(matches[0].source)
    return best
  }))
  const withheld=conflicts.some(row=>row.some(Boolean))
  if (!sources.size && !withheld) return null
  const result=present(rows,preferred,[...sources].join(' + '))
  if (withheld) result.conflicts=conflicts
  return partial || usable(result) ? result : null
}
