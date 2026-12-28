import { collaborators, normalizeSong, parseLyrics, type Part, type RecordingInfo, type Sheet, type Song } from './lyrics.ts'
import { vocalCredits } from './vocalCredits.ts'

export type Voice = {
  side?: 'left' | 'right' | 'center'; name?: string; backing?: boolean
  echo?: {start:number; voice:Voice}
}
export type Layout = { rows: (Voice | null)[][]; multiple: boolean; source: string }
export type DuetInput = {
  song: Song; sheet: Sheet; recording?: RecordingInfo; reference?: string; source?: string
}
const clean = (s: string) => s.normalize('NFKD').toLowerCase().replace(/ё/g,'е')
  .replace(/\p{M}|['’]/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const key = (s: string) => clean(s).replaceAll(' ','')
const backingTag = /^(?:back|bg|бэк)/i
const split = (s: string) => s.split(collaborators).map(name=>name.trim()).filter(Boolean)

// Service and catalogue credits determine the order, never who sings a line.
export function artistNames(song: Song, recording?: RecordingInfo) {
  const names = new Map<string,string>()
  for (const track of [song, recording]) {
    if (!track) continue
    const credits = normalizeSong({...track,album:''}).artist
    const guest = track.title.match(/(?:(?:^|[\s([])(?:featuring|feat\.?|ft\.?|совм\.)|[(\[]with)\s+([^)\]]+)/i)?.[1]
    for (const name of [...split(credits), ...split(guest || '')]) {
      if (key(name) && !names.has(key(name))) names.set(key(name),name)
    }
  }
  return names
}

type Role = { names: string[]; together: boolean; backing: boolean }
function role(section: string | undefined, artists:Map<string,string>): Role | null {
  if (!section) return null
  const backing = backingTag.test(section)
  const label = section.slice(section.indexOf(':') + 1).trim()
  if (!section.includes(':') || !label) return backing ? {names:[], together:false, backing} : null
  const together = /^(?:both|all|together|дуэт|оба|обе|все|вместе)$/i.test(label)
  if (together) return {names:[],together,backing}
  // Comma-separated changes ("A, B & Both") don't say which line belongs to whom.
  if (/[,;:()[\]\/]/.test(label)) return null
  const names = artists.has(key(label)) ? [label] : label.split(/\s*&\s*|\s+(?:and|и|\+)\s+/i)
  if (names.some(n=>!key(n) || n.length > 72 ||
    /^(?:unknown|uncredited|both|all|together|n\/a|instrumental|неизвестн\p{L}*|вместе|все|оба|обе)$/iu.test(n))) return null
  return {names,together:names.length>1,backing}
}

const parts = (sheet: Sheet) => sheet.lines.flatMap(line=>line.parts ?? [line])

// Some transcripts put a marked response on its own line while LRCLIB
// keeps it in parentheses. Split only a verified pair, at an original
// character boundary, and keep the original word clock for both fragments.
function withResponses(original: Part[], reference: Part[], cuts: Map<number,number>) {
  const pairs = new Set<string>()
  for (let i=1;i<reference.length;i++) {
    if (backingTag.test(reference[i].section || ''))
      pairs.add(key(reference[i-1].text)+'/'+key(reference[i].text))
  }
  if (!pairs.size) return original
  return original.flatMap((part,index)=>{
    const tail = /\([^()\n]+\)\s*$/.exec(part.text)
    if (!tail?.index) return [part]
    const lead = part.text.slice(0,tail.index)
    if (!key(lead) || !key(tail[0]) || !pairs.has(key(lead)+'/'+key(tail[0]))) return [part]
    cuts.set(index,tail.index)
    return [{text:lead},{text:tail[0]}]
  })
}

// Align a second transcript in reading order. Exact streams may break anywhere.
// For edits use the longest common subsequence of words. A token must be matched
// in every optimal path and all possible matches must agree on the singer.
export function align(target: Part[], reference: Part[]) {
  const left = target.map(p=>clean(p.text)), right = reference.map(p=>clean(p.text))
  const result = Array<string | undefined>(left.length).fill(undefined)
  const a = left.map(s=>s.replaceAll(' ','')), b = right.map(s=>s.replaceAll(' ',''))
  if (a.join('') === b.join('')) {
    let j = 0, offset = 0
    for (let i=0; i<a.length; i++) {
      let remaining = a[i].length
      const tags = new Set<string | undefined>()
      while (remaining && j<b.length) {
        const n = Math.min(remaining,b[j].length-offset)
        if (n) tags.add(reference[j].section)
        remaining -= n
        offset += n
        if (offset === b[j].length) { j++; offset = 0 }
      }
      if (tags.size === 1) result[i] = [...tags][0]
    }
    return result
  }
  const words = (rows: string[]) => rows.flatMap((s,line)=>s ? s.split(' ').map(text=>({text,line})) : [])
  const x = words(left), y = words(right)
  const width = y.length+1, cells = (x.length+1)*width
  if (!x.length || !y.length || cells > 1500000) return result
  const prefix = new Uint16Array(cells), suffix = new Uint16Array(cells)
  for (let i=0; i<x.length; i++) for (let j=0; j<y.length; j++) {
    const k = i*width + j
    prefix[k+width+1] = x[i].text === y[j].text ? prefix[k]+1 : Math.max(prefix[k+1],prefix[k+width])
  }
  const best = prefix[cells-1]
  if (best < Math.max(x.length,y.length)*.68) return result
  const ambiguous = new Set<number>()
  for (let i=x.length-1; i>=0; i--) {
    const {line,text} = x[i]
    for (let j=y.length; j>=0; j--) {
      const k = i*width+j
      if (prefix[k]+suffix[k+width] === best) ambiguous.add(line)
      if (j === y.length) continue
      const match = text === y[j].text
      suffix[k] = match ? suffix[k+width+1]+1 : Math.max(suffix[k+1],suffix[k+width])
      if (match && prefix[k]+1+suffix[k+width+1] === best) {
        const tag = reference[y[j].line].section
        if (!tag || (result[line] && result[line] !== tag)) ambiguous.add(line)
        result[line] = tag
      }
    }
  }
  for (const i of ambiguous) result[i] = undefined
  return result
}

function reviewed({song, sheet, recording}: DuetInput, artists: Map<string,string>) {
  if (!recording?.id || !sheet.timed || !recording.duration || !song.duration) return
  const title = key(normalizeSong(song).title)
  const credit = vocalCredits.find(c=>key(c.title) === title &&
    key(normalizeSong({...recording,album:''}).title) === title &&
    Math.abs(c.duration-recording.duration) <= 3 && Math.abs(c.duration-song.duration) <= 3 &&
    artists.has(key(c.artists[0])) && [...artists.keys()].every(id=>c.artists.some(n=>key(n) === id)) &&
    c.anchors.filter(at=>sheet.lines.some(l=>l.text && Math.abs(l.at-at)<1.25)).length >= 7)
  if (!credit) return
  for (const name of credit.artists) artists.set(key(name),name)
  return sheet.lines.flatMap(line=>{
    const match = !line.parts && line.text && credit.sections.find(([from,to])=>line.at>=from && line.at<to)
    return (line.parts ?? [line]).map(()=>match ? 'Vocal: '+match[2] : undefined)
  })
}

export function layout(input: DuetInput): Layout | null {
  const {song,sheet,recording,reference} = input
  const artists = artistNames(song,recording)
  let original = parts(sheet)
  let source = input.source || 'Разметка в тексте'
  let tags = original.map(p=>p.section)
  const cuts = new Map<number,number>()
  function compare(raw:string) {
    const other = parts(parseLyrics(raw))
    original = withResponses(original,other,cuts)
    return align(original,other)
  }
  if (reference) {
    tags = compare(reference)
    source = input.source || 'Ваш файл'
  } else if (!tags.some(tag=>role(tag,artists))) {
    if (recording?.reference) {
      tags = compare(recording.reference)
      source = 'LRCLIB'
    }
    if (!tags.some(tag=>role(tag,artists))) {
      const sections = reviewed(input,artists)
      if (!sections) return null
      cuts.clear()
      original = parts(sheet)
      tags = sections
      source = 'Проверенные партии'
    }
  }
  const roles = tags.map((tag,i)=>original[i].text ? role(tag,artists) : null)
  const performed = new Map<string,string>()
  for (const r of roles) for (const name of r?.names || []) {
    const id = key(name)
    if (!performed.has(id)) performed.set(id,artists.get(id) || name)
  }
  // Explicit joint and background tags carry information even without names.
  const shared = roles.some(r=>r?.together)
  if (performed.size < 2 && !shared && !roles.some(r=>r?.backing)) return null
  const order = [...artists.keys()].filter(id=>performed.has(id))
  for (const id of performed.keys()) if (!artists.has(id)) order.push(id)
  let previous = '', index = 0, part = 0
  function voice(r:Role | null): Voice | null {
    if (!r) { previous = ''; return null }
    const ids = r.names.map(key)
    const name = ids.map(id=>performed.get(id)).join(' & ') || (r.together ? 'Вместе' : '')
    const side = r.together ? 'center' : !ids.length ? undefined :
      order.indexOf(ids[0]) % 2 === 0 ? 'left' : 'right'
    const change = name !== previous
    if (!r.backing) previous = name
    return {side, name:change && name || undefined, backing:r.backing || undefined}
  }
  const rows = sheet.lines.map(line=>(line.parts ?? [line]).map((): Voice | null=>{
    const lead = voice(roles[index++])
    const start = cuts.get(part++)
    if (start===undefined) return lead
    const echo = roles[index++]
    if (!echo?.backing) return null
    return {...lead,echo:{start,voice:voice(echo)!}}
  }))
  return {rows, multiple:performed.size>2, source}
}
