import {artistCredits, normalizeSong, parseLyrics, type Part, type RecordingInfo, type Sheet, type Song} from './lyrics.ts'
import {vocalCredits, type Credits} from './vocalCredits.ts'
import {compact, edition, labelNames, nameKey as key, sameEdition, type Contributor} from './vocalMetadata.ts'
import {evidence, matchScore} from './vocalAlignment.ts'
import {isSpotifyCatalogUri} from './catalogIdentity.ts'
import {combine, present, type Layout, type Voice} from './vocalLayout.ts'
export {align} from './vocalAlignment.ts'
export {hasDialogue, type Voice, type Layout} from './vocalLayout.ts'

export type DuetInput = {
  song:Song; sheet:Sheet; recording?:RecordingInfo; reference?:string; source?:string; referenceCredits?:string[]; referenceRecording?:RecordingInfo; verifiedCredits?:Contributor[]
}
const backingTag = /^(?:back|bg|бэк)/i

export function artistNames(song:Song,recording?:RecordingInfo,verified:Contributor[] = []) {
  const names=new Map<string,string>()
  for (const track of [song,recording]) {
    if (!track) continue
    const meta={...track,artist:track.artist || '',title:track.title || ''}
    const artist=normalizeSong({...meta,album:track.album || ''}).artist
    for (const name of artistCredits({...meta,artist})) if (!names.has(key(name))) names.set(key(name),name)
  }
  for (const name of recording?.guests || []) if (!names.has(key(name))) names.set(key(name),name)
  for (const name of artistCredits({artist:'',title:'',artists:verified})) if (!names.has(key(name))) names.set(key(name),name)
  return names
}

type Role = {names:string[]; together:boolean; backing:boolean}
function roleReader(input:DuetInput,artists:Map<string,string>) {
  const aliases=new Map<string,string|null>()
  for (const track of [input.song,input.recording,{artists:input.verifiedCredits}]) for (const artist of track?.artists || []) {
    if (typeof artist==='string') continue
    const allowed=!artist.role || ['primary','featured','vocalist'].includes(artist.role)
    for (const label of [artist.name,...artist.aliases || []]) {
      const id=key(label), prior=aliases.get(id)
      aliases.set(id,allowed && (prior===undefined || prior===artist.name) ? artist.name : null)
    }
  }
  function resolve(label:string,allowUnknown:boolean) {
    const id=key(label)
    const anonymous = /^(?:мужской (?:голос|вокал)|женский (?:голос|вокал)|male voice|female voice|(?:голос|voice)\s+[1-9]\d?)$/i.test(label.trim())
    return aliases.has(id) ? aliases.get(id) : artists.get(id) || (allowUnknown || anonymous ? label.trim() : null)
  }
  return (section?:string,allowUnknown=false):Role|null=>{
    if (!section || /^(?:instrumental|инструментал|проигрыш)/i.test(section)) return null
    const backing=backingTag.test(section)
    const label=section.slice(section.indexOf(':')+1).trim()
    if (!section.includes(':') || !label) return backing ? {names:[],together:false,backing} : null
    if (/^(?:both|all|together|дуэт|оба|обе|все|вместе)$/i.test(label)) return {names:[],together:true,backing}
    const known=artists.has(key(label)) || aliases.has(key(label))
    if (!known && /[,;:()[\]\/]/.test(label)) return null
    const values=known ? [label] : label.split(/\s*[&×]\s*|\s+(?:and|и|\+|with|x|feat\.?|ft\.?|featuring)\s+/i)
    if (values.some(n=>!key(n) || n.length>72 ||
      /^(?:unknown|uncredited|both|all|together|n\/a|instrumental|неизвестн\p{L}*|вместе|все|оба|обе|artist|singer|tbd|none|guest|\?+)$/iu.test(n) ||
      /^(?:prod(?:uced)?\.?|remix(?:ed)?|producer|composer|written by|lyrics by|продюсер|автор)(?:\s|:|$)/i.test(n))) return null
    const names=values.map(label=>resolve(label,allowUnknown)).filter((n):n is string=>!!n)
    if (names.length!==values.length || new Set(names.map(key)).size!==names.length) return null
    return {names,together:names.length>1,backing}
  }
}

function identity({song,recording}:DuetInput,strict=true) {
  if (!recording) return 1
  const meta={...recording,artist:recording.artist || song.artist,title:recording.title || song.title}
  const a=normalizeSong(song), b=normalizeSong({...meta,album:recording.album || ''})
  if (!sameEdition(song,meta) || compact(a.title)!==compact(b.title)) return 0
  const known=new Set([...artistNames(song).keys(),...labelNames(song).map(key)])
  const actual=[...artistCredits({...meta,artist:b.artist}),b.artist].map(key)
  if (known.size && actual.length && !actual.some(id=>known.has(id))) return 0
  const delta=recording.duration-song.duration
  const short=/spotify/i.test(song.source || '') && !isSpotifyCatalogUri(song.trackId) && delta>=9 && delta<=15
  if (recording.duration && song.duration && Math.abs(delta)>(strict ? 4 : 10) && !short) return 0
  return (a.album && b.album && compact(a.album)!==compact(b.album) ? .85 : 1) * (short ? .95 : 1)
}

const parts = (sheet: Sheet) => sheet.lines.flatMap(line=>line.parts ?? [line])

// Some transcripts put a marked response on its own line while LRCLIB
// keeps it in parentheses. Split only a verified pair, at an original
// character boundary, and keep the original word clock for both fragments.
function withResponses(original: Part[], reference: Part[], cuts: Map<number,number>) {
  const pairs = new Set<string>()
  for (let i=1;i<reference.length;i++) {
    const first = reference[i-1].section, second = reference[i].section
    // compare() has canonicalized the section tags. A parenthesis can also
    // contain a second lead, provided both sides have explicit, distinct tags.
    const reply = first?.startsWith('Vocal: ') && second?.startsWith('Vocal: ') &&
      key(first)!==key(second) && ![first,second].some(tag=>tag==='Vocal: Both' || tag.includes(' & '))
    if (reply || backingTag.test(second || ''))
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

function matchesTiming(credit:Credits, sheet:Sheet, playback:number, catalogue?:number, authoritative=false) {
  const {duration,anchors} = credit
  if (authoritative && Math.abs(duration-playback)>3) return false
  // Spotify can report a seek limit about 12 seconds before the end of
  // the transcript. Validate against the LRC, never trim or rescale it.
  const short = duration - Math.min(playback,catalogue || playback)
  if (short > 15 || Math.max(playback,catalogue || playback) > duration+3) return false
  const errors = anchors.map(at=>sheet.lines.reduce((nearest,l)=>
    l.text ? Math.min(nearest,Math.abs(l.at-at)) : nearest,Infinity))
  if (catalogue && short <= 3) return errors.filter(e=>e<1.25).length >= anchors.length-1
  return errors.every(e=>e<1.25) && errors.reduce((sum,e)=>sum+e,0) / errors.length < .6
}

export function creditsForSong(song: Song) {
  const title = compact(normalizeSong(song).title)
  return vocalCredits.filter(c=>compact(c.title)===title && edition(c)===edition(song))
}

function reviewed({song, sheet, recording}: DuetInput, artists: Map<string,string>) {
  if (!sheet.timed || !song.duration) return
  const title = compact(normalizeSong(song).title)
  if (recording?.title && compact(normalizeSong({...recording,artist:recording.artist || song.artist,album:''}).title) !== title) return
  // Hints from other catalogue entries must never override the selected edition.
  const selected = recording?.guests ? artistNames(song,{...recording,guests:undefined}) : artists
  if (!selected.size) return
  const credit = creditsForSong(song).find(c=>
    [...selected.keys()].every(id=>c.artists.some(n=>key(n) === id)) &&
    matchesTiming(c,sheet,song.duration,recording?.duration,isSpotifyCatalogUri(song.trackId)))
  if (!credit) return
  if (selected.size===1) artists.clear()
  for (const name of credit.artists) artists.set(key(name),name)
  const starts = new Set<number>()
  let previousSection: Credits['sections'][number] | undefined
  const tags = sheet.lines.flatMap((line,index)=>{
    const match = !line.parts && line.text && credit.sections.find(([from,to])=>line.at>=from && line.at<to)
    if (match && match!==previousSection) {
      starts.add(index)
      previousSection = match
    }
    return (line.parts ?? [line]).map(()=>match ? 'Vocal: '+match[2] : undefined)
  })
  return {tags,starts}
}

// Return partial evidence for the worker. A partial candidate with one
// vocalist alone must not activate dialogue mode.
export function candidate(input:DuetInput):Layout|null {
  const {song,sheet,recording,reference}=input
  const strictQuality=identity(input.referenceRecording ? {...input,recording:input.referenceRecording} : input)
  const directQuality=identity(input,false)
  if (!directQuality) return null
  // Credits discover participants. Only an explicit line annotation can place one.
  const artists=artistNames(song,recording,input.verifiedCredits)
  if (reference && input.referenceCredits) for (const name of input.referenceCredits) {
    if (key(name) && !artists.has(key(name))) artists.set(key(name),name)
  }
  const role=roleReader(input,artists)
  const original=parts(sheet)
  function arrange(tags:(string|undefined)[],source:string,cuts=new Map<number,number>(),
    scores?:number[],starts?:Set<number>,allowUnknown:(tag?:string)=>boolean=()=>false):Layout|null {
    const roles=tags.map(tag=>role(tag,allowUnknown(tag)))
    let shift=0
    for (const part of cuts.keys()) {
      const i=part+shift++
      const a=roles[i], b=roles[i+1]
      if (!b?.backing && (!a || !b || a.backing || a.together || b.together ||
          key(a.names[0])===key(b.names[0]))) roles[i]=roles[i+1]=null
    }
    let index=0, part=0
    function voice(start=false):Voice|null {
      const r=roles[index], score=scores?.[index] ?? 100
      index++
      if (!r || score<76) return null
      return {state:r.together ? 'multiple_performers' : r.names.length ? 'single_performer' : 'unknown',
        performers:r.names,backing:r.backing || undefined,score,start:start || undefined}
    }
    const rows=sheet.lines.map((line,i)=>(line.parts || [line]).map((p,j)=>{
      const lead=voice(j===0 && starts?.has(i))
      const start=cuts.get(part++)
      if (start===undefined) return p.text ? lead : null
      const reply=voice()
      if (!reply) return null
      return {...lead || {state:'unknown' as const,performers:[],score:0},echo:{start,voice:reply}}
    }))
    return rows.some(row=>row.some(Boolean)) ? present(rows,[...artists.values()],source) : null
  }
  function compare(raw:string,source:string,quality:number,manual=false) {
    const cuts=new Map<number,number>()
    // AMLL explicitly identifies TTML agents even when the song catalogue has
    // only one credit. An extra agent must be corroborated by the actual
    // aligned transcript, never by one isolated unknown annotation.
    const hidden=source==='AMLL' && artists.size===1
    const other=parts(parseLyrics(raw,[...artists.values(),...labelNames(song),...labelNames({artist:'',title:'',artists:input.verifiedCredits}),...input.referenceCredits || []])).map(p=>{
      const r=role(p.section,manual || hidden)
      const name=r?.names.join(' & ') || (r?.together ? 'Both' : '')
      return {text:p.text,section:r ? (r.backing ? 'Background' : 'Vocal')+(name ? ': '+name : '') : undefined}
    })
    const target=withResponses(original,other,cuts)
    const matches=evidence(target,other)
    const corroborated=new Set<string>()
    if (hidden) {
      let anchored=false
      const counts=new Map<string,{parts:number;lead:number}>()
      for (const m of matches) {
        if (m.similarity!==1 || m.coverage<.95 || m.context<.8) continue
        const r=role(m.tag,true)
        if (!r || r.together || r.names.length!==1) continue
        const id=key(r.names[0])
        if (artists.has(id)) { if (!r.backing) anchored=true; continue }
        const count=counts.get(id) || {parts:0,lead:0}
        count.parts++; if (!r.backing) count.lead++
        counts.set(id,count)
      }
      if (anchored) for (const [id,count] of counts) if (count.parts>=2 && count.lead) corroborated.add(id)
    }
    const allowUnknown=(tag?:string)=>manual || (!!corroborated.size &&
      !!role(tag,true)?.names.every(n=>artists.has(key(n)) || corroborated.has(key(n))))
    const scores=matches.map(m=>{
      const r=role(m.tag,allowUnknown(m.tag))
      const identified=r?.names.length && r.names.every(n=>artists.has(key(n)))
      return matchScore(m,quality,identified ? 1 : r?.together ? .9 : .75)
    })
    return arrange(matches.map(m=>m.tag),source,cuts,scores,undefined,allowUnknown)
  }
  if (reference) {
    const manual=!input.source
    const quality=manual ? directQuality : strictQuality
    return quality ? compare(reference,input.source || 'Ваш файл',quality,manual) : null
  }
  const sections=strictQuality ? reviewed(input,artists) : undefined
  const verified=sections && arrange(sections.tags,'Проверенные партии',new Map(),undefined,sections.starts)
  // Selected lyrics are already edition-checked. A modest duration difference
  // must not discard their own marks. Unknown extra names need explicit,
  // repeated evidence when the catalogue already names multiple participants.
  const tags=original.map(p=>p.section)
  const labelKey=(tag?:string)=>tag?.includes(':') ? key(tag.slice(tag.indexOf(':')+1)) : ''
  const counts=new Map<string,number>()
  for (const tag of tags) if (tag && !backingTag.test(tag) && labelKey(tag))
    counts.set(labelKey(tag),(counts.get(labelKey(tag)) || 0)+1)
  const embedded=arrange(tags,'Разметка в тексте',new Map(),undefined,undefined,
    tag=>!!tag && (artists.size<=1 || (counts.get(labelKey(tag)) || 0)>=2))
  const companion=strictQuality && recording?.reference ? compare(recording.reference,'LRCLIB',strictQuality) : null
  // Never silently override an explicit contradictory label with a reviewed
  // timing profile or a separate transcript. Only compatible evidence merges.
  return combine([verified,embedded,companion].filter((v):v is Layout=>!!v),[...artists.values()],true)
}
export function layout(input:DuetInput) {
  const plan=candidate(input)
  return plan && combine([plan],plan.order)
}
