import type {Song} from './lyrics.ts'
import {artistCredits, edition, folded, guestTag, nameKey, sameEdition, type Contributor} from './vocalMetadata.ts'
import {invoke, isTauri} from '@tauri-apps/api/core'

// MusicBrainz identifies credited performers, not their timing or lyric lines.
// A recording must be unambiguous before its credits can supply label hints.
type Artist = {id?:string; name?:string}
type Credit = {name?:string; artist?:Artist; joinphrase?:string}
type Relation = {type?:string; 'target-type'?:string; artist?:Artist; attributes?:string[]; 'target-credit'?:string}
type Release = {title?:string; status?:string}
type Recording = {
  id?:string; title?:string; length?:number; disambiguation?:string
  'artist-credit'?:Credit[]; releases?:Release[]; relations?:Relation[]; isrcs?:string[]
}
type Query = {title:string; artist:string; album:string; isrc?:string}
type Transport = {
  search(query:Query, signal:AbortSignal):Promise<unknown>
  lookup(id:string, signal:AbortSignal):Promise<unknown>
}
const mbid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const cleanText = (value:unknown):string =>
  typeof value==='string' && value.length<=240 && !/[\p{Cc}\p{Cf}]/u.test(value) ? value.trim() : ''
const titleKey = (value:string) => folded(value.replace(guestTag,''))
const canonicalISRC = (value?:unknown) => {
  const code=(typeof value==='string' ? value : '').replace(/-/g,'').trim().toUpperCase()
  return /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(code) ? code : undefined
}
const nonVocalEdition = /(?:instrumental|karaoke)/i
const explicitFeature = /\b(?:feat(?:uring)?|ft)\b|совм\./i
const excludedJoin = /\b(?:prod(?:uced)?|remix(?:ed)?|arrang(?:ed|ement)|written|conducted|performed on)\b/i
const blockedRole = /^(?:producer|co-producer|executive producer|remixer|instrument|instruments|instrumentalist|composer|writer|lyricist|arranger|engineer|mix|mixing|recording engineer|mastering|conductor|orchestrator|performing orchestra|concertmaster)$/i
const backing = /(?:background|backing|choir|chorus|b[áa]ckup)/i
const lead = /^(?:lead vocals?|solo vocals?|solo|rap(?:ping)?(?: vocals?)?)$/i
const nonSinging = /(?:whistl|beatbox|spoken word|mouth sounds|humming|vocal effects)/i

function queryFor(song:Song):Query | undefined {
  const title=cleanText(song.title.replace(guestTag,''))
  const artist=cleanText(artistCredits(song)[0])
  const album=cleanText(song.album)
  if (!title || !artist || !Number.isFinite(song.duration) || song.duration<=0 ||
      nonVocalEdition.test(edition(song)) || (song.album && !album)) return
  // Only metadata fields are sent, never lyrics, local paths, service IDs or account details.
  return {title,artist,album,isrc:canonicalISRC(song.isrc)}
}
function matchingAlbum(song:Song,recording:Recording) {
  if (!song.album.trim()) return ''
  return (Array.isArray(recording.releases) ? recording.releases : [])
    .map(r=>cleanText(r?.title)).find(title=>title && folded(title)===folded(song.album))
}
function artistMatches(song:Song,recording:Recording) {
  const names=new Set((Array.isArray(recording['artist-credit']) ? recording['artist-credit'] : [])
    .flatMap(c=>[c?.name,c?.artist?.name]).map(cleanText).filter(Boolean).map(nameKey))
  const expected=artistCredits(song).map(nameKey)
  return expected.length>0 && expected.every(name=>names.has(name))
}
function isMatch(song:Song,recording:Recording,lookup:boolean) {
  if (!recording || !mbid.test(cleanText(recording.id))) return false
  const title=cleanText(recording.title)
  const album=matchingAlbum(song,recording)
  if (!title || !titleKey(title) || titleKey(title)!==titleKey(song.title) ||
      typeof recording.length!=='number' || !Number.isFinite(recording.length) ||
      recording.length<=0 || Math.abs(recording.length/1000-song.duration)>3 ||
      album===undefined || !artistMatches(song,recording)) return false
  // Disambiguation can mark a live/remix/karaoke recording even when its title is unqualified.
  const detail=cleanText(recording.disambiguation)
  const candidate={artist:song.artist,title:detail ? title+' ('+detail+')' : title,album}
  if (!sameEdition(song,candidate) || nonVocalEdition.test(edition(candidate))) return false
  const isrc=canonicalISRC(song.isrc)
  if (isrc && (lookup || Array.isArray(recording.isrcs)) &&
      !recording.isrcs?.some(code=>canonicalISRC(code)===isrc)) return false
  return true
}
function recordings(response:unknown):Recording[] {
  if (!response || typeof response!=='object' ||
      !Array.isArray((response as {recordings?:unknown}).recordings)) throw Error('Invalid MusicBrainz search')
  const page=response as {recordings:Recording[];count?:number}
  // An incomplete search page cannot prove that the matched recording is unique.
  if ((typeof page.count==='number' && page.count>page.recordings.length) || page.recordings.length>12) return []
  return page.recordings
}
function uniqueMatch(song:Song,response:unknown):Recording | undefined {
  const seen=new Map<string,Recording>()
  for (const record of recordings(response)) if (isMatch(song,record,false))
    seen.set(record.id!.toLowerCase(),record)
  return seen.size===1 ? [...seen.values()][0] : undefined
}

function verifiedCredits(recording:Recording):Contributor[] {
  const names=new Map<string,Exclude<Contributor,string>>()
  const restricted=new Set<string>(), vocalists=new Map<string,{name:string; aliases:string[]}>()
  const idsFor=(artist?:Artist,n?:string) =>
    [artist?.name,n].map(cleanText).filter(Boolean).map(nameKey)
  for (const relation of Array.isArray(recording.relations) ? recording.relations : []) {
    if (!relation || relation['target-type']!=='artist') continue
    const name=cleanText(relation.artist?.name)
    if (!name) continue
    const aliases=[cleanText(relation['target-credit'])].filter(n=>n && nameKey(n)!==nameKey(name))
    const ids=idsFor(relation.artist,aliases[0])
    const attributes=Array.isArray(relation.attributes) ? relation.attributes.map(cleanText).filter(Boolean) : []
    const kind=cleanText(relation.type)
    if (kind==='vocal') {
      // Guest backing vocals, choir and generic uncredited vocals do not establish a duet lead.
      const explicitLead=attributes.some(a=>lead.test(a))
      const guest=attributes.some(a=>/^guest$/i.test(a)) && !attributes.some(a=>backing.test(a) || nonSinging.test(a))
      if (explicitLead || guest) for (const id of ids) vocalists.set(id,{name,aliases})
      else if (attributes.some(a=>backing.test(a) || nonSinging.test(a))) for (const id of ids) restricted.add(id)
    } else if (blockedRole.test(kind)) for (const id of ids) restricted.add(id)
  }
  const add=(name:string,role:'primary'|'featured'|'vocalist',aliases:string[]=[])=>{
    const id=nameKey(name)
    if (!id || names.has(id)) return
    names.set(id,{name,role,...(aliases.length ? {aliases} : {})})
  }
  let previous='', featured=false
  for (const credit of Array.isArray(recording['artist-credit']) ? recording['artist-credit'] : []) {
    if (!credit) continue
    if (explicitFeature.test(previous)) featured=true
    const name=cleanText(credit.name) || cleanText(credit.artist?.name)
    const canonical=cleanText(credit.artist?.name)
    const ids=idsFor(credit.artist,name)
    const vocal=ids.map(id=>vocalists.get(id)).find(Boolean)
    const blocked=ids.some(id=>restricted.has(id)) || excludedJoin.test(previous)
    if (name && (vocal || !blocked)) add(name, vocal ? 'vocalist' : featured ? 'featured' : 'primary',
      [canonical,...(vocal?.aliases || [])].filter(n=>n && nameKey(n)!==nameKey(name)))
    previous=cleanText(credit.joinphrase)
  }
  for (const vocal of new Set(vocalists.values())) {
    if (![vocal.name,...vocal.aliases].map(nameKey).some(id=>
        [...names.values()].some(n=>[n.name,...n.aliases || []].map(nameKey).includes(id))))
      add(vocal.name,'vocalist',vocal.aliases)
  }
  return [...names.values()]
}

const day=86_400_000
// In-memory only; bounded positive and negative entries, transient failures never cached.
export function createMusicBrainzProvider(transport:Transport,now:()=>number=Date.now) {
  const cache=new Map<string,{entries:Contributor[];expires:number}>()
  return async (song:Song,signal:AbortSignal):Promise<Contributor[]> => {
    signal.throwIfAborted()
    const query=queryFor(song)
    if (!query) return []
    const key=JSON.stringify([query,Math.round(song.duration),edition(song),artistCredits(song).map(nameKey)])
    const saved=cache.get(key)
    if (saved && saved.expires>now()) return saved.entries
    if (saved) cache.delete(key)
    const found=uniqueMatch(song,await transport.search(query,signal))
    signal.throwIfAborted()
    let entries:Contributor[]=[]
    if (found) {
      const result=await transport.lookup(found.id!,signal)
      signal.throwIfAborted()
      const record=result as Recording
      if (record && mbid.test(cleanText(record.id)) && record.id!.toLowerCase()===found.id!.toLowerCase() &&
          isMatch(song,record,true)) entries=verifiedCredits(record)
    }
    cache.set(key,{entries,expires:now()+(entries.length>1 ? 7*day : day)})
    while (cache.size>64) cache.delete(cache.keys().next().value!)
    return entries
  }
}

// A native request already on the blocking pool finishes or times out; switching
// tracks cancels this JS result and prevents the second metadata request.
function abortable<T>(request:()=>Promise<T>,signal:AbortSignal):Promise<T> {
  signal.throwIfAborted()
  return new Promise((resolve,reject)=>{
    const stop=()=>reject(signal.reason)
    signal.addEventListener('abort',stop,{once:true})
    Promise.resolve().then(()=>{signal.throwIfAborted();return request()})
      .then(resolve,reject).finally(()=>signal.removeEventListener('abort',stop))
  })
}
const provider=createMusicBrainzProvider({
  search:(query,signal)=>abortable(()=>invoke('musicbrainz_recordings',{...query,isrc:query.isrc || null}),signal),
  lookup:(id,signal)=>abortable(()=>invoke('musicbrainz_recording',{id}),signal)
})
export async function musicBrainzVocalCredits(song:Song,signal:AbortSignal):Promise<Contributor[]> {
  if (typeof window==='undefined' || !isTauri()) return []
  return provider(song,signal)
}
