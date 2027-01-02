import { artistNames, hasDialogue, candidate, type DuetInput, type Layout } from './duet'
import {combine, distinct} from './vocalLayout'
import {nameKey, sameEdition, type Contributor} from './vocalMetadata'
import { artistCredits, normalizeSong, type VocalReference } from './lyrics'

// The optional catalogue is searched locally. Only a public file ID is sent
// to GitHub. Keep one dated copy, not a separate index per track.
const base = 'https://raw.githubusercontent.com/amll-dev/amll-ttml-db/refs/heads/main/'
const index = base + 'metadata/raw-lyrics-index.jsonl'
const day = 86400000
async function download(url: string, limit: number) {
  const response = await fetch(url,{signal:AbortSignal.timeout(9000), credentials:'omit',
    referrerPolicy:'no-referrer',redirect:'error'})
  if (response.status===429 || response.status===503) {
    const delay=Number(response.headers.get('Retry-After')) || 60
    const cache=await self.caches?.open('vitra-vocals-v1').catch(()=>undefined)
    await cache?.put(base,new Response('',{headers:{retry:String(Date.now()+Math.max(60,delay)*1000)}})).catch(()=>{})
    throw Error('busy')
  }
  if (!response.ok || !response.body || Number(response.headers.get('Content-Length')) > limit) throw Error()
  const reader = response.body.getReader(), decoder = new TextDecoder()
  let length = 0, text = ''
  for (;;) {
    const {value,done} = await reader.read()
    if (done) return text + decoder.decode()
    length += value.length
    if (length>limit) { void reader.cancel(); throw Error() }
    text += decoder.decode(value,{stream:true})
  }
}
async function catalogue() {
  const cache = await self.caches?.open('vitra-vocals-v1').catch(()=>undefined)
  const retry=await cache?.match(base).catch(()=>undefined)
  if (retry && Number(retry.headers.get('retry'))>Date.now()) throw Error('busy')
  const saved = await cache?.match(index).catch(()=>undefined)
  if (saved && Date.now()-Number(saved.headers.get('saved'))<7*day) return saved.text()
  const data = await download(index, 5000000).catch(error=>{
    if (saved) return saved.text()
    throw error
  })
  if (!data.startsWith('{')) throw Error()
  await cache?.put(index,new Response(data,{headers:{saved:String(Date.now())}})).catch(()=>{})
  return data
}
const clean = (s: string) => s.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
async function communityFiles(input: DuetInput) {
  const artists = artistNames(input.song,input.recording,input.verifiedCredits)
  const files = new Map<string,number>()
  if (!artists.size) return []
  const title = clean(normalizeSong(input.song).title)
  const primary = artists.keys().next().value
  if (!primary || !title) return []
  const entries = (await catalogue()).split('\n')
  for (let i=entries.length-1;i>=0;i--) {
    const row = entries[i]
    if (!row || !clean(row).includes(title)) continue
    try {
      const {metadata,rawLyricFile} = JSON.parse(row)
      const info = new Map<string,string[]>(metadata)
      const name = info.get('musicName')?.find(s=>clean(normalizeSong({title:s,artist:'',album:'',duration:0}).title)===title)
      if (!name) continue
      const album=info.get('album')?.[0]
      if (!sameEdition(input.song,{artist:'',title:name,album,isrc:info.get('isrc')?.[0]})) continue
      const spotify=info.get('spotifyId')
      if (input.song.trackId && /spotify/i.test(input.song.source || '') && spotify?.length &&
          !spotify.includes(input.song.trackId.replace(/^spotify:track:/,''))) continue
      const names=new Set(artistCredits({artist:'',artists:info.get('artists'),title:name}).map(nameKey))
      // Even if both catalogues list just one artist, the TTML can contain
      // multiple agents. Only the aligned transcript establishes their roles.
      if (!names.has(primary)) continue
      if (![...artists.keys()].every(id=>names.has(id)) && ![...names].every(id=>artists.has(id))) continue
      // Newer submissions use mixed-case IDs and sometimes credit several
      // uploaders. Still allow only a single safe filename under raw-lyrics.
      if (typeof rawLyricFile==='string' && /^\d{1,16}-[\w,-]{1,100}-[\w-]{8}\.ttml$/.test(rawLyricFile))
        files.set(rawLyricFile,Math.abs(names.size-artists.size))
    } catch { /* Skip malformed catalogue rows. */ }
  }
  return [...files].sort((a,b)=>a[1]-b[1]).slice(0,3).map(([id])=>id)
}

// A worker lives for one song. It can ask the main thread for a queued
// LRCLIB request or an inert XML parse, and is terminated on track changes.
type Message = {input:DuetInput; community:boolean; online:boolean; metadataOnline:boolean} |
  {contributors:Contributor[]; failed?:boolean} | {references:VocalReference[]; failed?:boolean} | {ttml:string}
let input:DuetInput, community=false, online=false, failed=false, result:Layout | null=null
let files:string[] | undefined
const plans:Layout[]=[]
let names:string[]=[]
function add(next:Layout|null) {
  if (next) plans.push(next)
  result=combine(plans,names)
}
function consider(reference:string,source:string,referenceCredits?:string[]) {
  if (!reference) return
  try { add(candidate({...input,reference,source,referenceCredits})) }
  catch { failed=true }
}
function complete() {
  return hasDialogue(result) && ((result?.source==='Проверенные партии' && !result.conflicts?.some(row=>row.some(Boolean))) ||
    input.sheet.lines.every((line,i)=>!line.text || result?.rows[i].every(v=>v && v.state!=='unknown')))
}
function local() {
  names=[...artistNames(input.song,input.recording,input.verifiedCredits).values()]
  plans.length=0; result=null
  const first=candidate(input)
  if (first?.source.includes('Проверенные партии')) names=distinct([...first.order,...names])
  add(first)
}
function done() {
  // Artist credits are possible participants. Explicit recording-level vocal
  // relations and non-conflicting lead marks are stronger evidence, not a way
  // of guessing any unmarked lines.
  const partial=combine(plans,names,true)
  const vocalists=artistCredits({artist:'',title:'',artists:(input.verifiedCredits || []).filter(a=>typeof a!=='string' && a.role==='vocalist')})
  const confirmed=distinct([...vocalists,...(partial?.rows.flatMap(row=>row.flatMap(v=>
    [v,v?.echo?.voice].filter(voice=>voice && !voice.backing).flatMap(voice=>voice?.performers || []))) || [])])
  self.postMessage({result,failed,freshEvidence:!!partial,participants:distinct([...names,...partial?.order || []]),confirmed})
}
function requestReferences() {
  if (!complete() && online && names.length) {
    self.postMessage({lookup:names,verifiedCredits:input.verifiedCredits || []})
    return true
  }
  return false
}
self.onmessage = async ({data}:{data:Message}) => {
  try {
    if ('input' in data) {
      input = data.input
      community = data.community
      online = data.online
      local()
      if (input.reference || complete()) { done(); return }
      if (data.metadataOnline) { self.postMessage({creditsLookup:true}); return }
      if (requestReferences()) return
    } else if ('contributors' in data) {
      failed ||= !!data.failed
      input={...input,verifiedCredits:data.contributors}
      local()
      if (requestReferences()) return
    } else if ('references' in data) {
      failed ||= !!data.failed
      for (const {text,credits} of data.references) consider(text,'LRCLIB',credits)
    } else consider(data.ttml,'AMLL')
    if (!complete() && community) {
      files ??= await communityFiles(input)
      while (files.length) {
        try {
          const xml = await download(base+'raw-lyrics/'+files.shift(),512000)
          self.postMessage({xml})
          return
        } catch (e) { failed=true; if (e instanceof Error && e.message==='busy') break }
      }
    }
  } catch { failed=true }
  done()
}
