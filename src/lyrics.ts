export type Word = { at: number; text: string }
export type Part = { text: string; words?: Word[]; section?: string }
export type Line = Part & { at: number; parts?: Part[] }
export type Song = { title: string; artist: string; album: string; duration: number }
export type Sheet = { lines: Line[]; timed: boolean }
export type RecordingInfo = { artist: string; title: string; duration: number; id?: number; reference?: string }
export type Result = { text: string; instrumental: boolean; recording?: RecordingInfo }
export type LyricsPriority = 'words' | 'lines'

const stamp = (min: string, sec: string) => Number(min) * 60 + Number(sec.replace(',', '.'))
// Only consume structural tags in an annotated document. Bracketed lyrics,
// parenthetical echoes and untagged files must not acquire a singer.
const vocalTag = /^\[((?:verse|pre[- ]?chorus|post[- ]?chorus|chorus|refrain|hook|bridge|intro|outro|breakdown|interlude|instrumental|solo|background(?: vocals?)?|backing(?: vocals?)?|bg|vocal|куплет|припев|предприпев|бридж|вступление|проигрыш|бэк[- ]?вокал|вокал)(?:\s+\d+)?(?:\s*:[^\]\r\n]{1,180})?)\]\s*/i
export function hasVocalTags(text: string) {
  return text.split(/\r?\n/).some(row => {
    const tag = vocalTag.exec(row.replace(/^(?:\s*\[\d+:[\d.,]+\])*\s*/,''))?.[1]
    return tag && (tag.includes(':') || /^(?:bg|back|бэк)/i.test(tag))
  })
}
export function parseLyrics(raw: string): Sheet {
  const offset = Number(raw.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1] || 0) / 1000
  const lines: Line[] = [], plain: Line[] = []
  let totalMarks = 0
  let section: string | undefined
  const annotated = raw.includes('[') && hasVocalTags(raw)
  for (const row of raw.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const tags = [...row.matchAll(/\[(\d{1,4}):([0-5]?\d(?:[.,]\d{1,3})?)\]/g)]
    let body = (tags.length ? row.slice(tags.at(-1)!.index! + tags.at(-1)![0].length) : row).trim()
    const label = annotated && vocalTag.exec(body)
    if (label) {
      section = label[1]
      body = body.slice(label[0].length)
      if (!body) continue
    } else if (annotated && /^\[[^\]]+\]$/.test(body)) section = undefined
    if (!tags.length) {
      if (body && !/^\s*\[(ar|ti|al|by|length|re|ve|offset|au):/i.test(body))
        plain.push({ at: 0, text:body, section })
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
      lines.push({ at: Math.max(0, t), text, section, words: words.length && marks[0].index === 0 ? words : undefined })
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
  id?: number; trackName: string; artistName: string; duration: number; albumName?: string
  hasWordSync?: boolean; hasSyncedLyrics?: boolean; hasPlainLyrics?: boolean
  instrumental?: boolean; syncedLyrics?: string | null; plainLyrics?: string | null; lyricsfile?: string
}
const clean = (s: string) => s.normalize('NFKC').toLowerCase().replace(/ё/g,'е')
  .replace(/[à-åçè-ïñò-öù-ýÿ]/g, c => c.normalize('NFD')[0]).replace(/[^\p{L}\d]/gu, '')
const artistName = (s: string) => s.replace(/(?:\s*[-–—]\s*Topic|\s*vevo|\s+official(?:\s+channel)?)\s*$/i,'').trim()
export const collaborators = /[,;、&]|\s(?:feat\.?|ft\.?|featuring|x|×|совм\.)\s/i
const lead = (s: string) => artistName(s).split(collaborators)[0].trim()
export const artistKey = (s: string) => {
  const name = clean(lead(s))
  return name === 'ледигага' || name === 'лэдигага' ? 'ladygaga' : name
}
const base = (s: string) => s
  .replace(/[\u200B-\u200D\uFEFF]/g,'').replace(/\s+/g,' ')
  .replace(/\s*[(\[]\s*(?:(?:официальн(?:ый|ое)\s+)?(?:видео(?:клип)?|клип|аудио|текст(?: песни)?)|премьера (?:клипа|трека|песни)(?:,?\s*\d{4})?|official lyric[s]? video|clean version)\s*[\])]/gi,'')
  .replace(/\s*[(\[]\s*(?:(?:feat\.?|ft\.?|featuring|with)\s+[^\])]+|(?:official\s+)?(?:(?:music|lyric|lyrics)\s+)?(?:video|audio|visualizer|lyrics?|клип|аудио)(?:\s+(?:hd|4k))?|(?:\d{4}\s*)?remaster(?:ed)?(?:\s*\d{4})?|album version|main version|explicit|hd|4k)\s*[\])]/gi,'')
  .replace(/\s+(?:[-–—|]\s+)(?:(?:official\s+)?(?:music |lyric )?(?:video|audio|lyrics?)|(?:\d{4}\s*)?remaster(?:ed)?(?:\s*\d{4})?|spotify|youtube(?: music)?|яндекс музыка)$/i,'')
  .replace(/\s+(?:feat\.?|ft\.?|featuring|совм\.)\s+.+$/i, '').trim()
const splitTitle = /\s+[-–—|]\s+/
const generic = /^(?:youtube(?: music)?|spotify|яндекс[. ]?музыка|yandex music|vk музыка|apple music)$/i
export function normalizeSong(song: Song): Song {
  let title = base(song.title)
  let artist = generic.test(song.artist.trim()) ? '' : artistName(song.artist)
  const parts = title.split(splitTitle)
  if (parts.length > 1) {
    if (!artist || artistKey(artist) === artistKey(parts[0])) {
      if (!artist || !artist.includes(' ')) artist = parts[0]
      title = parts.slice(1).join(' - ')
    } else if (artistKey(artist) === artistKey(parts.at(-1)!)) title = parts.slice(0,-1).join(' - ')
  }
  if (/^(?:(?:леди|лэди)\s*гага|ladygaga)$/i.test(artist)) artist = 'Lady Gaga'
  return { ...song, title:base(title) || song.title.trim(), artist }
}
export function timing(r: Recording) {
  if (r.hasWordSync || (r.hasWordSync !== false && r.lyricsfile && /^\s*words:\s*$/m.test(r.lyricsfile)) ||
      /<\d{1,4}:\d{1,2}[.,\d]*>/.test(r.syncedLyrics || '')) return 3
  if (r.hasSyncedLyrics || r.syncedLyrics || (r.lyricsfile && /^lines:\s*$/m.test(r.lyricsfile))) return 2
  if (r.hasPlainLyrics || r.plainLyrics) return 1
  return 0
}
function score(candidate: Recording, song: Song, priority: LyricsPriority, actual?: number) {
  if (!valid(candidate)) return -1
  const kind = actual ?? timing(candidate)
  if (!kind && !candidate.instrumental) return -1
  const rec = normalizeSong({title:candidate.trackName, artist:candidate.artistName, album:'',duration:0})
  if (!clean(song.title) || clean(rec.title) !== clean(song.title)) return -1
  if (song.artist && clean(rec.artist) !== clean(song.artist) &&
      !song.artist.split(collaborators).some(a => artistKey(a) && artistKey(a) === artistKey(rec.artist)) &&
      !rec.artist.split(collaborators).some(a => artistKey(a) && artistKey(a) === artistKey(song.artist))) return -1
  const diff = song.duration && candidate.duration ? Math.abs(candidate.duration - song.duration) : 0
  if (diff > 10) return -1
  const album = song.album && candidate.albumName && clean(song.album) === clean(candidate.albumName)
  // Prefer the requested format among close takes. A large duration mismatch
  // matters more than the sync type, and instrumental entries are a last resort.
  const weights = priority === 'words' ? [0,40,58,74] : [0,40,74,58]
  return 45 + weights[kind] - diff * 2 - (diff > 3 ? 18 : 0) +
    (album ? 6 : 0) + (clean(rec.artist) === clean(song.artist) ? 2 : 0)
}
function valid(value: Recording) {
  return !!value && typeof value.trackName === 'string' && typeof value.artistName === 'string' &&
    (value.albumName == null || typeof value.albumName === 'string') &&
    (value.duration == null || Number.isFinite(value.duration)) &&
    (value.id == null || (Number.isSafeInteger(value.id) && value.id > 0))
}
export function rank(matches: Recording[], song: Song, priority: LyricsPriority = 'words') {
  const normalized = normalizeSong(song)
  return matches.map(m => ({m, score:score(m,normalized,priority)})).filter(a => a.score >= 0)
    .sort((a,b) => b.score - a.score).map(item => item.m)
}
function extract(track?: Recording): Result {
  if (!track) return {text:'',instrumental:false}
  const enhanced = track.lyricsfile && track.hasWordSync !== false
    ? lyricsfileLrc(track.lyricsfile, !track.syncedLyrics) : ''
  for (const text of [enhanced, track.syncedLyrics, track.plainLyrics]) {
    if (typeof text !== 'string' || !text.trim() || text.length > 200000) continue
    try {
      if (!parseLyrics(text).lines.length) continue
      const reference = [track.plainLyrics, track.syncedLyrics].find(other =>
        typeof other === 'string' && other !== text && other.length <= 200000 && hasVocalTags(other))
      return {text, instrumental:false, recording:{id:track.id, artist:track.artistName,
        title:track.trackName, duration:track.duration, reference:reference || undefined}}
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
      ...options, signal, headers:{'Lrclib-Client':'VITRA v0.2.31 (https://github.com/Tomochkaaa1/VITRA)'},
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
    nextRequest = Date.now() + 240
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
  return {fields, free, broad:fields.toString() !== broad.toString() ? broad : null}
}

export async function findRecordings(input: Song, signal: AbortSignal, priority: LyricsPriority) {
  const song = normalizeSong(input)
  const {fields, free, broad} = queries(song)
  const list: Recording[] = []
  const seen = new Set<number | string>()
  for (const query of [free, fields, broad]) {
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
  const song = normalizeSong(input)
  if (!song.title) return extract()
  const preferred = priority === 'words' ? 3 : 2
  let best = extract(), bestScore = -1, failure: unknown
  const tried = new Set<number>()
  const {fields, free, broad} = queries(song)
  for (const query of [fields, free, broad]) {
    // A broad title search is for missing lyrics, not a reason to delay a usable sync.
    if (!query || (query === broad && best.text && parseLyrics(best.text).timed)) break
    const attempt = best.text ? AbortSignal.any([signal, AbortSignal.timeout(2500)]) : signal
    try {
      const matches = rank(await search(query,attempt), song, priority)
      if (!song.artist && new Set(matches.map(m => artistKey(m.artistName))).size > 1) return extract()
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
        const sheet = parseLyrics(result.text)
        const actual = sheet.lines.some(l => l.words) ? 3 : sheet.timed ? 2 : 1
        const quality = score(match,song,priority,actual)
        if (quality > bestScore) {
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
