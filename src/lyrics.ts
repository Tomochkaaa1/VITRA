import {artistCredits, artistName, collaborators, edition, guestTag, labelNames, nameKey, sameEdition, splitArtists, type Metadata, type Contributor} from './vocalMetadata.ts'
import {isSpotifyCatalogUri} from './catalogIdentity.ts'
export {artistCredits, collaborators}

export type Word = { at: number; text: string }
export type Part = { text: string; words?: Word[]; section?: string }
export type Line = Part & { at: number; parts?: Part[] }
export type Song = Metadata & { album: string; duration: number; source?: string }
export type Sheet = { lines: Line[]; timed: boolean }
export type RecordingInfo = Metadata & { duration: number; id?: number; reference?: string; guests?: string[] }
export type VocalReference = {text:string; credits:string[]; recording?:RecordingInfo}
export type Result = { text: string; instrumental: boolean; recording?: RecordingInfo }
export type LyricsPriority = 'words' | 'lines'

const stamp = (min: string, sec: string) => Number(min) * 60 + Number(sec.replace(',', '.'))
// Only consume structural tags in an annotated document. Bracketed lyrics,
// parenthetical echoes and untagged files must not acquire a singer.
const vocalTag = /^\[\s*((?:verse|(?:pre[- ]?|post[- ]?)?chorus|refrain|hook|bridge|intro|outro|break(?:down)?|interlude|instrumental|solo|rap|part|drop|background(?: vocals?)?|backing(?: vocals?)?|bg|vocals?|куплет|(?:пред[- ]?|пост[- ]?)?припев|бридж|вступление|проигрыш|интро|аутро|переход|хук|рефрен|дроп|инструментал|бэк[- ]?вокал|вокал)(?:\s+(?:\d+|[IVX]+))?(?:\s*(?:[:：]|\s[–—-]\s)[^\]\r\n]{1,180})?)\s*\]\s*/i
const shortTag = /^(?:\[([^\]\r\n]{1,120})\]\s*|([^:\n]{1,72})[:：]\s*)/
function labels(raw:string, credits:string[]) {
  const known = new Map(credits.map(name=>[clean(name),name]))
  // An LRC may list additional singers even if the player reports only one.
  // The artist field only supplies spelling for explicit short speaker labels.
  for (const match of raw.matchAll(/^\s*\[ar:\s*([^\]\r\n]{1,250})\]\s*$/gim)) {
    for (const name of artistCredits({artist:match[1],title:''})) known.set(clean(name),name)
  }
  const special = new Map([['M','Мужской вокал'],['F','Женский вокал'],['D','Вместе']])
  const starts = raw.split(/\r?\n/).map(row=>row.replace(/^(?:\s*\[\d+:[\d.,]+\])*\s*/,''))
  const voice = /^\[(?:voice|singer|vocal|вокал|голос|исполнитель)\s*#?([1-9]\d?)\]\s*/i
  const numbered = new Set(starts.map(s=>voice.exec(s)?.[1]).filter(Boolean)).size >= 2
  // Require two distinct markers before interpreting single letters as Walaoke.
  const walaoke = new Set(starts.map(s=>/^([MFD]):/.exec(s)?.[1]).filter(Boolean)).size >= 2
  function read(body:string) {
    const speaker = numbered && voice.exec(body)
    if (speaker) return {section:'Vocal: Голос '+speaker[1],length:speaker[0].length}
    const header=/^(?:\(([^()]+)\)|([^\[\]():：]+[:：].+))$/.exec(body)
    const unwrapped=header && vocalTag.exec('['+(header[1] || header[2])+']')
    if (unwrapped) return {section:unwrapped[1].replace(/：|\s+[–—-]\s+/,':').trim(),length:body.length}
    const tag = vocalTag.exec(body)
    if (tag) return {section:tag[1].replace(/：|\s+[–—-]\s+/,':').trim(), length:tag[0].length}
    const short = shortTag.exec(body)
    if (!short) return
    const label = (short[1] || short[2]).trim()
    const pair = label.split(/\s*&\s*|\s+\+\s+/)
    const name = (walaoke && short[2] && special.get(label)) ||
      (/^(?:both|all|together|вместе|все|оба|обе)$/i.test(label) && short[1]) ||
      (pair.length>1 && pair.every(s=>known.has(clean(s))) && pair.join(' & ')) ||
      (/^[\p{L}\p{N}]/u.test(label) && known.get(clean(label)))
    if (name) return {section:'Vocal: '+name,length:short[0].length}
  }
  if (starts.some(body=>{
    const tag = read(body)?.section
    return tag && (tag.includes(':') || /^(?:bg|back|бэк)/i.test(tag))
  })) return read
}
export function hasVocalTags(text:string, credits:string[] = []) {
  return !!labels(text,credits)
}
export function parseLyrics(raw: string, credits:string[] = []): Sheet {
  const offset = Number(raw.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1] || 0) / 1000
  const lines: Line[] = [], plain: Line[] = []
  let totalMarks = 0
  let section: string | undefined
  const annotated = /[\[：:]/.test(raw) && labels(raw,credits)
  for (const row of raw.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const tags = [...row.matchAll(/\[(\d{1,4}):([0-5]?\d(?:[.,]\d{1,3})?)\]/g)]
    let body = (tags.length ? row.slice(tags.at(-1)!.index! + tags.at(-1)![0].length) : row).trim()
    if (annotated && !body) section=undefined
    const label = annotated && annotated(body)
    let assigned = section
    if (label) {
      body = body.slice(label.length)
      if (!body) { section=label.section; continue }
      // An inline speaker credit identifies only this cue.
      assigned=label.section
      section=undefined
    } else if (annotated && /^\[[^\]]+\]$/.test(body)) assigned = section = undefined
    if (!tags.length) {
      if (body && !/^\s*\[(ar|ti|al|by|length|re|ve|offset|au):/i.test(body))
        plain.push({ at: 0, text:body, section:assigned })
      continue
    }
    const marks = [...body.matchAll(/<(\d{1,4}):([0-5]?\d(?:[.,]\d{1,3})?)>/g)]
    totalMarks += marks.length * tags.length
    if (totalMarks > 30000 || tags.length > 200) throw Error('В тексте слишком много меток')
    const text = body.replace(/<\d{1,4}:[\d.,]+>/g, '').trim()
    for (const tag of tags) {
      const t = stamp(tag[1], tag[2]) - offset
      const words = marks.map((m, i) => ({
        at: stamp(m[1], m[2]) - offset + t - (stamp(tags[0][1], tags[0][2]) - offset),
        text: body.slice(m.index! + m[0].length, marks[i+1]?.index ?? body.length),
      })).filter(w => w.text)
      lines.push({ at: Math.max(0, t), text, section:assigned, words: words.length && marks[0].index === 0 ? words : undefined })
      if (lines.length > 3000) throw new Error('В тексте слишком много строк')
    }
  }
  if (!lines.some(line => line.text)) return { timed: false, lines: plain.slice(0, 3000) }
  const compact: Line[] = []
  for (const line of lines.sort((a,b) => a.at - b.at)) {
    const prev = compact.at(-1)
    if (prev && prev.at === line.at) {
      if (line.text && prev.text !== line.text) {
        if (!prev.text) { compact[compact.length-1] = line; continue }
        prev.parts ??= [{text:prev.text, words:prev.words, section:prev.section}]
        prev.parts.push(line)
        prev.text = [prev.text, line.text].filter(Boolean).join('\n')
        prev.words = undefined
        prev.section = undefined
      }
    } else compact.push(line)
  }
  return { timed: true, lines: compact.filter((l, i) => l.text ||
    (compact[i+1] && compact[i+1].at - l.at > 3)) }
}

export function lineAt(lines: Line[], t: number) {
  let lo = 0, hi = lines.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (lines[mid].at <= t) lo = mid + 1
    else hi = mid
  }
  return lo - 1
}

// Lyricsfile 1.0 uses absolute milliseconds, including the times of individual
// words. Read only the scalar fields from LRCLIB's block format. Never evaluate
// arbitrary YAML tags or aliases. Other layouts fall back to the supplied LRC.
type Cue = { ms?: number; text?: string }
type Row = Cue & { words: Cue[] }
const stampMs = (ms: number) => String(Math.floor(ms / 60000)).padStart(2, '0') + ':' +
  String(Math.floor(ms / 1000) % 60).padStart(2,'0') + '.' + String(ms % 1000).padStart(3, '0')
function scalar(value: string) {
  if (!value || '!&*|>{['.includes(value[0])) return undefined
  if (value.startsWith("'")) return value.endsWith("'") ? value.slice(1,-1).replace(/''/g, "'") : undefined
  if (value.startsWith('"')) {
    try { return JSON.parse(value) as string } catch { return undefined }
  }
  return value
}
export function lyricsfileLrc(raw: string, allowLines = false): string {
  if (typeof raw !== 'string' || raw.length > 750000) return ''
  const rows: Row[] = []
  let inLines = false, indent = -1, wordIndent = -1, words = false, last: Cue | undefined
  for (const line of raw.split(/\r?\n/)) {
    if (!inLines) { inLines = /^lines:\s*$/.test(line); continue }
    if (!line.trim() || /^\s*#/.test(line)) continue
    if (/^\S/.test(line) && !line.startsWith('- ')) break
    const m = /^( *)(- )?([a-z_]+):\s*(.*?)\s*$/.exec(line)
    if (!m) return ''
    const [, spaces, bullet, field, value] = m
    const depth = spaces.length
    if (bullet && (indent < 0 || depth === indent)) {
      if (rows.length >= 3000) return ''
      indent = depth
      words = false
      wordIndent = -1
      const row: Row = { words: [] }
      rows.push(row)
      last = row
    } else if (bullet && words && depth > indent) {
      if (wordIndent > 0 && wordIndent !== depth) return ''
      wordIndent = depth
      last = {}
      rows.at(-1)!.words.push(last)
    } else if (depth === indent + 2 && !bullet) {
      last = rows.at(-1)
      words = field === 'words'
    } else if (bullet || wordIndent < 0 || depth !== wordIndent + 2) return ''
    if (!last) return ''
    if (field === 'start_ms' && /^\d{1,8}$/.test(value)) last.ms = Number(value)
    if (field === 'text') last.text = scalar(value)
  }
  let enhanced = false
  const lines: string[] = []
  for (const row of rows) {
    if (row.ms == null || row.text == null || /[\r\n]/.test(row.text)) return ''
    let text = row.text
    // Some releases omit spaces between word tokens. Keep the line's spelling
    // and spacing and insert marks only when every token matches in order.
    if (row.words.length) {
      let end = 0, previous = 0, marked = ''
      for (const word of row.words) {
        const token = word.text?.trim()
        if (word.ms == null || word.ms < previous || !token) { marked = ''; break }
        const start = end + text.slice(end).search(/\S/)
        if (start < end || !text.startsWith(token,start)) { marked = ''; break }
        marked += text.slice(end,start) + '<' + stampMs(word.ms) + '>' + token
        end = start + token.length
        previous = word.ms
      }
      if (marked && !text.slice(end).trim()) {
        text = marked
        enhanced = true
      }
    }
    lines.push('[' + stampMs(row.ms) + ']' + text)
  }
  return enhanced || allowLines ? lines.join('\n') : ''
}

export type Recording = {
  id?: number; trackName: string; artistName: string; duration: number; albumName?: string; isrc?: string
  hasWordSync?: boolean; hasSyncedLyrics?: boolean; hasPlainLyrics?: boolean
  instrumental?: boolean; syncedLyrics?: string | null; plainLyrics?: string | null; lyricsfile?: string
}
const clean = (s: string) => s.normalize('NFKC').toLowerCase().replace(/ё/g,'е')
  .replace(/\p{Script=Latin}/gu, c => c.normalize('NFD')[0]).replace(/[^\p{L}\d]/gu, '')
const lead = (s:string) => splitArtists(s)[0] || ''
export const artistKey = (s:string) => nameKey(lead(s))
const base = (s: string) => s.normalize('NFKC')
  .replace(/[\u200B-\u200D\uFEFF]/g,'').replace(/\s+/g,' ').replace(guestTag,'')
  .replace(/\s*[(\[]\s*(?:(?:официальн(?:ый|ое)\s+)?(?:видео(?:клип)?|клип|аудио|текст(?: песни)?)|премьера (?:клипа|трека|песни)(?:,?\s*\d{4})?|official lyric[s]? video|clean version)\s*[\])]/gi,'')
  .replace(/\s*[(\[]\s*(?:(?:feat\.?|ft\.?|featuring|with)\s+[^\])]+|(?:official\s+)?(?:(?:music|lyric|lyrics)\s+)?(?:video|audio|visualizer|lyrics?|клип|аудио)(?:\s+(?:hd|4k))?|(?:\d{4}\s*)?remaster(?:ed)?(?:\s*\d{4})?|album version|main version|explicit|hd|4k)\s*[\])]/gi,'')
  .replace(/\s+(?:[-–—|]\s+)(?:(?:official\s+)?(?:music |lyric )?(?:video|audio|lyrics?)|(?:\d{4}\s*)?remaster(?:ed)?(?:\s*\d{4})?|spotify|youtube(?: music)?|яндекс музыка)$/i,'')
  .replace(/\s+[-–—|]\s+(?:official (?:music |lyric )?video|official audio|lyrics?|аудио|текст песни|официальный клип)(?:\s+(?:hd|4k))?$/i,'').trim()
const splitTitle = /\s+[-–—|]\s+/
const generic = /^(?:youtube(?: music)?|spotify|яндекс[. ]?музыка|yandex music|vk музыка|apple music)$/i
export function normalizeSong(song: Song): Song {
  let title = base(song.title)
  let artist = generic.test(song.artist.trim()) ? '' : artistName(song.artist)
    .replace(guestTag,(_match,a,b)=>' & '+(a||b))
  const parts = title.split(splitTitle)
  if (parts.length > 1) {
    if (!artist || artistKey(artist) === artistKey(parts[0])) {
      if (!artist || !artist.includes(' ') || parts[0].split(collaborators).length>artist.split(collaborators).length) artist = parts[0]
      title = parts.slice(1).join(' - ')
    } else if (artistKey(artist) === artistKey(parts.at(-1)!)) title = parts.slice(0,-1).join(' - ')
  }
  if (/^(?:(?:леди|лэди)\s*гага|ladygaga)$/i.test(artist)) artist = 'Lady Gaga'
  return { ...song, title:base(title) || song.title.trim(), artist }
}
function catalogSong(input:Song) {
  const song = normalizeSong(input)
  song.releaseKind=edition(input)
  if (!song.artist && !input.artists?.length && !input.albumArtist) return song
  const credits = artistCredits({...input,artist:song.artist})
  if (credits.length) song.artist = credits.join(' & ')
  return song
}
export function timing(r: Recording) {
  if (r.hasWordSync || (r.hasWordSync !== false && r.lyricsfile && /^\s*words:\s*$/m.test(r.lyricsfile)) ||
      /<\d{1,4}:\d{1,2}[.,\d]*>/.test(r.syncedLyrics || '')) return 3
  if (r.hasSyncedLyrics || r.syncedLyrics || (r.lyricsfile && /^lines:\s*$/m.test(r.lyricsfile))) return 2
  if (r.hasPlainLyrics || r.plainLyrics) return 1
  return 0
}
// Windows Spotify may expose the crossfade/seek boundary. Only allow the
// longer studio take when the title and an artist already matched exactly.
function spotifyWindow(song:Song) {
  return /spotify/i.test(song.source || '') && !isSpotifyCatalogUri(song.trackId) && song.duration >= 60 && !!song.artist
}
function score(candidate: Recording, song: Song, priority: LyricsPriority, actual?: number) {
  if (!valid(candidate)) return -1
  const kind = actual ?? timing(candidate)
  if (!kind && !candidate.instrumental) return -1
  const rec = catalogSong({title:candidate.trackName, artist:candidate.artistName, album:'',duration:0})
  if (!clean(song.title) || clean(rec.title) !== clean(song.title)) return -1
  if (!sameEdition(song,{...rec,album:candidate.albumName,title:candidate.trackName})) return -1
  const expected = new Set(artistCredits(song).map(nameKey))
  const actualArtists = new Set(artistCredits(rec).map(nameKey))
  if (expected.has(nameKey(rec.artist))) {
    actualArtists.clear()
    actualArtists.add(nameKey(rec.artist))
  }
  for (const c of song.artists || []) if (typeof c!=='string' &&
    c.aliases?.some(n=>actualArtists.has(nameKey(n)))) actualArtists.add(nameKey(c.name))
  const overlap = [...expected].filter(id=>actualArtists.has(id)).length
  if (song.artist && (!overlap || (expected.size>1 && actualArtists.size>1 && overlap<2))) return -1
  const delta = song.duration && candidate.duration ? candidate.duration - song.duration : 0
  const shortened = spotifyWindow(song) && delta >= 9 && delta <= 15 &&
    actualArtists.has(artistKey(song.artist))
  const diff = shortened ? Math.abs(delta-12) : Math.abs(delta)
  if (diff > 10) return -1
  const album = song.album && candidate.albumName && clean(song.album) === clean(candidate.albumName)
  // Prefer the requested format among close takes. A large duration mismatch
  // matters more than the sync type, and instrumental entries are a last resort.
  const weights = priority === 'words' ? [0,40,58,74] : [0,40,74,58]
  return 45 + weights[kind] - diff * 2 - (diff > 3 ? 18 : 0) - (shortened ? 3 : 0) +
    (album ? 6 : 0) + (clean(rec.artist) === clean(song.artist) ? 2 : 0)
}
function valid(value: Recording) {
  return !!value && typeof value.trackName === 'string' && typeof value.artistName === 'string' &&
    (value.albumName == null || typeof value.albumName === 'string') &&
    (value.duration == null || Number.isFinite(value.duration)) &&
    (value.id == null || (Number.isSafeInteger(value.id) && value.id > 0))
}
export function rank(matches: Recording[], song: Song, priority: LyricsPriority = 'words') {
  const normalized = catalogSong(song)
  return matches.map(m => ({m, score:score(m,normalized,priority)})).filter(a => a.score >= 0)
    .sort((a,b) => b.score - a.score).map(item => item.m)
}
function truncatedWords(enhanced:string, synced:string) {
  const words = parseLyrics(enhanced).lines.filter(l=>l.text)
  const lrc = parseLyrics(synced)
  const lines = lrc.lines.filter(l=>l.text)
  if (!lrc.timed || !words.length || lines.length < 6) return false
  const size = (rows:Line[])=>rows.reduce((n,l)=>n+clean(l.text).length,0)
  // Compare content length, not line count. Word sync often joins two LRC lines.
  const ratio = size(words)/size(lines)
  return ratio < .8 && (words[0].at-lines[0].at>7 ||
    lines.at(-1)!.at-words.at(-1)!.at>7 || ratio < .55)
}
function extract(track?: Recording): Result {
  if (!track) return {text:'',instrumental:false}
  let enhanced = track.lyricsfile && track.hasWordSync !== false
    ? lyricsfileLrc(track.lyricsfile, !track.syncedLyrics) : ''
  if (enhanced && typeof track.syncedLyrics==='string' && track.syncedLyrics.length<=200000) {
    try { if (truncatedWords(enhanced,track.syncedLyrics)) enhanced = '' }
    catch { /* Each representation is validated independently below. */ }
  }
  for (const text of [enhanced, track.syncedLyrics, track.plainLyrics]) {
    if (typeof text !== 'string' || !text.trim() || text.length > 200000) continue
    try {
      if (!parseLyrics(text).lines.length) continue
      const credits = artistCredits({artist:track.artistName,title:track.trackName})
      const reference = [track.plainLyrics, track.syncedLyrics].find(other =>
        typeof other === 'string' && other !== text && other.length <= 200000 && hasVocalTags(other,credits))
      return {text, instrumental:false, recording:{id:track.id, artist:track.artistName,
        title:track.trackName, album:track.albumName, duration:track.duration, reference:reference || undefined}}
    } catch { /* try the next format */ }
  }
  return {text:'',instrumental:!!track.instrumental}
}
export function bestMatch(matches: Recording[], song: Song, priority: LyricsPriority = 'words') {
  let fallback = extract()
  for (const match of rank(matches,song,priority)) {
    const result = extract(match)
    if (result.text) return result
    if (result.instrumental) fallback = result
  }
  return fallback
}

let waitUntil = 0, nextRequest = 0
let queue = Promise.resolve()
const options = { credentials:'omit', referrerPolicy:'no-referrer', redirect:'error' } as const
const busyMessage = 'LRCLIB просит подождать. Повторите поиск позже.'
async function request(path: string, signal: AbortSignal) {
  const previous = queue
  let release!: () => void
  queue = new Promise<void>(resolve => { release = resolve })
  await previous
  try {
    signal.throwIfAborted()
    if (Date.now() < waitUntil) throw Error(busyMessage)
    if (Date.now() < nextRequest) await new Promise(done => setTimeout(done, nextRequest-Date.now()))
    signal.throwIfAborted()
    const response = await fetch('https://lrclib.net/api/' + path,{
      ...options, signal, headers:{'Lrclib-Client':'VITRA v0.2.38 (https://github.com/Tomochkaaa1/VITRA)'},
    })
    if (response.status === 429 || response.status === 503) {
      const after = response.headers.get('Retry-After') || ''
      const delay = (/^\d+$/.test(after) ? Number(after)*1000 : Date.parse(after) - Date.now()) ||
        (response.status === 429 ? 60000 : 1000)
      waitUntil = Date.now() + Math.max(1000, delay) * (1 + Math.random() * .2)
      throw Error(busyMessage)
    }
    if (response.status === 404 || response.status === 405) return null
    if (!response.ok) throw Error('LRCLIB сейчас недоступен')
    return await response.json()
  } finally {
    nextRequest = Date.now() + 420
    release()
  }
}
async function search(params: URLSearchParams, signal: AbortSignal): Promise<Recording[]> {
  const path = 'search?' + params
  // v2 contains metadata only. Older servers return complete records from v1.
  let data = await request('v2/' + path,signal)
  if (!Array.isArray(data)) data = await request(path,signal)
  if (!Array.isArray(data)) throw Error('Не удалось прочитать ответ LRCLIB')
  return data.filter(valid).filter((r: Recording) => timing(r) || r.instrumental).slice(0,50)
}
export async function searchCatalog(query: string, signal: AbortSignal) {
  const q = query.trim().replace(/\s+[-–—]\s+/g,' ')
  if (!q) return []
  return (await search(new URLSearchParams({q}),signal)).filter(r => timing(r) > 0)
}

export async function readRecording(track: Recording, signal: AbortSignal): Promise<Result> {
  if (track.syncedLyrics || track.plainLyrics || track.lyricsfile || !track.id || !timing(track)) return extract(track)
  const data = await request('get/' + track.id, signal)
  return valid(data) && data.id === track.id ? extract(data) : extract()
}
function queries(song: Song) {
  const fields = new URLSearchParams({track_name:song.title})
  if (song.artist) fields.set('artist_name', lead(song.artist))
  const free = new URLSearchParams({q:[song.artist,song.title].filter(Boolean).join(' ')})
  const title = song.title.replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/ё/gi,'е')
  const broad = new URLSearchParams({track_name:title || song.title})
  const other = artistCredits(song)
    .find(name=>name && artistKey(name)!==artistKey(song.artist))
  const guest = other && new URLSearchParams({track_name:song.title,artist_name:other})
  const simplified = title && clean(title) && song.artist && title !== song.title &&
    new URLSearchParams({track_name:title,artist_name:lead(song.artist)})
  return {fields, free, simplified, guest, broad:fields.toString() !== broad.toString() ? broad : null}
}

// Search only metadata already associated with this recording. A collaboration
// may be indexed by the complete credit, a guest, or an alias instead of the
// lead alone. Keep a fixed request budget, and revalidate every detailed result.
export async function vocalReferences(input:Song, recording:RecordingInfo, names:string[], signal:AbortSignal, verified:Contributor[] = []) {
  const recorded={...recording,artist:recording.artist || '',title:recording.title || ''}
  const trusted = [...new Map([...artistCredits(input),...artistCredits(recorded),
    ...artistCredits({artist:'',title:'',artists:verified})].map(name=>[nameKey(name),name])).values()]
  const contributors:Contributor[] = trusted.map(name=>({name,aliases:[...input.artists || [],...recording.artists || [],...verified]
    .flatMap(a=>typeof a!=='string' && nameKey(a.name)===nameKey(name) ? a.aliases || [] : [])}))
  const song = catalogSong({...input,artists:contributors.length ? contributors : input.artists})
  const aliases = [...labelNames(input),...labelNames(recorded),...labelNames({artist:'',title:'',artists:verified})]
  const searches = new Map<string,URLSearchParams>()
  const field=(artist:string)=>{
    if (!artist) return
    const query=new URLSearchParams({track_name:song.title,artist_name:artist})
    searches.set(query.toString(),query)
  }
  field(lead(song.artist))
  if (trusted.length>1) field(trusted.join(' & '))
  for (const artist of [...trusted,...aliases]) field(artist)
  if (!searches.size) searches.set('',queries(song).fields)
  const full=queries(song).free
  const references = new Map<string,VocalReference>(), detailed=new Set<number>()
  const expected=new Set([...trusted,...aliases].map(nameKey))
  const authoritative=isSpotifyCatalogUri(input.trackId)
  let failure:unknown, detailCount=0
  function acceptable(row:Recording) {
    if (!rank([row],song).length || row.instrumental) return false
    const candidate={artist:row.artistName,title:row.trackName,album:row.albumName,isrc:typeof row.isrc==='string' ? row.isrc : undefined}
    if (!sameEdition(input,candidate) || (recorded.title && !sameEdition(recorded,candidate))) return false
    if (authoritative && (!Number.isFinite(row.duration) || Math.abs(row.duration-input.duration)>3)) return false
    const delta=row.duration-(recording.duration || input.duration)
    if (!authoritative && recording.duration && row.duration && Math.abs(delta)>3 &&
        !(spotifyWindow(input) && Math.abs(Math.abs(delta)-12)<=2 && Math.abs(row.duration-input.duration)<=15)) return false
    return !expected.size || artistCredits(candidate).some(n=>expected.has(nameKey(n)))
  }
  function collect(row:Recording) {
    const credits=artistCredits({artist:row.artistName,title:row.trackName,album:row.albumName})
    for (const text of [row.plainLyrics,row.syncedLyrics,typeof row.lyricsfile==='string' ? lyricsfileLrc(row.lyricsfile,true) : '']) {
      if (typeof text!=='string' || text.length>100000 || references.has(text)) continue
      if (!/^(?:\s*\[\d+:[\d.,]+\])*\s*(?:\[[^\d\]]|[^\s[：:][^：:\r\n]{0,71}[：:])/m.test(text)) continue
      if (!hasVocalTags(text,[...names,...credits,...aliases])) continue
      const exact=authoritative ? {id:row.id,title:row.trackName,artist:row.artistName,album:row.albumName,duration:row.duration,isrc:row.isrc} : undefined
      references.set(text,{text,credits,...(exact ? {recording:exact} : {})})
      if (references.size===4) return
    }
  }
  async function examine(data:unknown) {
    if (!Array.isArray(data)) return
    for (const row of rank(data.slice(0,50),song)) {
      signal.throwIfAborted()
      if (row.id===recording.id && recording.reference || !acceptable(row)) continue
      collect(row)
      if (references.size===4) return
      // A metadata-only v2 row, or v1 row advertising an omitted richer
      // representation, may hide a separate annotated transcript. Retrieve at
      // most two exact candidate IDs across the entire search.
      if (detailCount<2 && row.id && !detailed.has(row.id) &&
          ((row.hasPlainLyrics && !row.plainLyrics) || (row.hasSyncedLyrics && !row.syncedLyrics) || (row.hasWordSync && !row.lyricsfile))) {
        detailed.add(row.id);detailCount++
        try {
          const detail=await request('get/'+row.id,signal)
          if (valid(detail) && detail.id===row.id && acceptable(detail)) collect(detail)
        } catch (error) { failure=error; if (signal.aborted || Date.now()<waitUntil) throw error }
      }
      if (references.size===4) return
    }
  }
  const queriesToTry=[...searches.values()].slice(0,4)
  for (const query of queriesToTry) {
    try { await examine(await request('search?'+query,signal)) }
    catch (error) { failure=error; if (signal.aborted || Date.now()<waitUntil) break }
    if (references.size===4) return [...references.values()]
  }
  // The documented v2 search can list additional word-sync IDs without
  // downloading their text. Use one last bounded metadata lookup if v1 did
  // not expose a tagged candidate, then fetch only validated advertised IDs.
  if (!references.size && !signal.aborted && Date.now()>=waitUntil && detailCount<2) {
    try { await examine(await request('v2/search?'+(trusted.length>1 ? full : queriesToTry[0]),signal)) }
    catch (error) { failure=error }
  }
  signal.throwIfAborted()
  if (!references.size && failure) throw failure
  return [...references.values()]
}
export async function findRecordings(input: Song, signal: AbortSignal, priority: LyricsPriority) {
  const song = catalogSong(input)
  const {fields, free, simplified, guest, broad} = queries(song)
  const list: Recording[] = []
  const seen = new Set<number | string>()
  for (const query of [free, fields, simplified, guest, broad]) {
    if (!query || (!song.title && query !== free)) continue
    const rows = await search(query, signal).catch(error => {
      if (signal.aborted || !list.length) throw error
      return []
    })
    for (const row of rows) {
      const key = row.id ?? JSON.stringify([row.trackName,row.artistName,row.albumName,row.duration,timing(row)])
      if (!timing(row) || seen.has(key)) continue
      seen.add(key)
      list.push(row)
    }
    const first = rank(list,song,priority)
    if (first.length && timing(first[0]) === (priority === 'words' ? 3 : 2)) break
    if (query === fields && first.length) break
  }
  const first = rank(list,song,priority)
  return [...first, ...list.filter(r => !first.includes(r))]
}

export async function fetchLyrics(input: Song, signal: AbortSignal, priority: LyricsPriority = 'words'): Promise<Result> {
  const song = catalogSong(input)
  if (!song.title) return extract()
  const preferred = priority === 'words' ? 3 : 2
  let best = extract(), bestScore = -1, failure: unknown
  const tried = new Set<number>()
  const credits = new Set(artistCredits({...input,artist:song.artist}).map(clean))
  const {fields, free, simplified, guest, broad} = queries(song)
  for (const query of [fields, free, simplified, guest, broad]) {
    if (!query) continue
    if (query!==fields && query!==free && best.text && parseLyrics(best.text).timed) break
    const attempt = best.text ? AbortSignal.any([signal, AbortSignal.timeout(2500)]) : signal
    try {
      const matches = rank(await search(query,attempt), song, priority)
      if (!song.artist && new Set(matches.map(m => artistKey(m.artistName))).size > 1) return extract()
      // Some services only supply the lead singer. Keep one consistent extra
      // credit list from matching editions as a search hint, never a vocal role.
      const groups = new Map<string,string[]>()
      for (const row of matches) {
        const extra = artistCredits({artist:row.artistName,title:row.trackName}).filter(s=>
          !credits.has(clean(s)) && !s.split('/').every(part=>credits.has(clean(part))))
        if (extra.length && credits.size && extra.length<=8) groups.set(extra.map(clean).sort().join(','),extra)
      }
      for (const match of matches) {
        if (!timing(match)) { if (!best.text) best.instrumental = true; continue }
        if (match.id && tried.has(match.id)) continue
        if (score(match,song,priority) <= bestScore) continue
        if (match.id) {
          if (tried.size >= 5) continue
          tried.add(match.id)
        }
        let result: Result
        try { result = await readRecording(match,attempt) }
        catch (error) {
          if (attempt.aborted || Date.now() < waitUntil) throw error
          failure = error
          continue
        }
        if (!result.text) continue
        const loaded = result.recording
        if (loaded && score({...match,trackName:loaded.title,artistName:loaded.artist,
          albumName:loaded.album,duration:loaded.duration},song,priority)<0) continue
        const sheet = parseLyrics(result.text)
        const actual = sheet.lines.some(l => l.words) ? 3 : sheet.timed ? 2 : 1
        if (actual===2 && preferred===3 && timing(match)===3 && result.text===best.text) return best
        const quality = score(match,song,priority,actual)
        if (quality > bestScore) {
          if (result.recording && groups.size===1) result.recording.guests = [...groups.values()][0]
          best = result
          bestScore = quality
          if (actual === preferred) return best
        }
      }
    } catch (error) {
      if (signal.aborted || Date.now() < waitUntil) {
        if (best.text && !signal.aborted) return best
        throw error
      }
      failure = error
    }
  }
  if (!best.text && failure) throw failure
  return best
}

// Separate, explicit action only. The LRCLIB setting never enables this request.
export async function fetchPlain(artist: string, title: string, signal: AbortSignal) {
  const parts = [artist.trim(), title.trim()]
  if (parts.some(s => !s || /^\.\.?$/.test(s))) throw Error('Укажите песню и исполнителя')
  const url = 'https://api.lyrics.ovh/v1/' + parts.map(encodeURIComponent).join('/')
  const response = await fetch(url, {...options, signal})
  if (response.status === 404) throw Error('На lyrics.ovh нет текста для этой песни')
  if (!response.ok) throw Error('Не удалось подключиться к lyrics.ovh')
  const raw = (await response.json())?.lyrics
  const text = typeof raw === 'string' ? raw.replace(/^Paroles de la chanson .+ par .+\r?\n/i, '').trim() : ''
  if (!text || text.length > 200000 || /^<(?:!DOCTYPE|html)\b/i.test(text) || !parseLyrics(text).lines.length)
    throw Error('На lyrics.ovh нет текста для этой песни')
  return text
}
