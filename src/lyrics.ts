export type Word = { at: number; text: string }
export type Line = { at: number; text: string; words?: Word[] }
export type Song = { title: string; artist: string; album: string; duration: number }
export type Sheet = { lines: Line[]; timed: boolean }
export type Result = { text: string; instrumental: boolean }

const stamp = (min: string, sec: string) => Number(min) * 60 + Number(sec.replace(',', '.'))
export function parseLyrics(raw: string): Sheet {
  const offset = Number(raw.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1] || 0) / 1000
  const lines: Line[] = [], plain: Line[] = []
  let totalMarks = 0
  for (const row of raw.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const tags = [...row.matchAll(/\[(\d{1,4}):([0-5]?\d(?:[.,]\d{1,3})?)\]/g)]
    if (!tags.length) {
      if (row.trim() && !/^\s*\[(ar|ti|al|by|length|re|ve|offset|au):/i.test(row))
        plain.push({ at: 0, text: row.trim() })
      continue
    }
    const body = row.slice(tags.at(-1)!.index! + tags.at(-1)![0].length).trim()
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
      lines.push({ at: Math.max(0, t), text, words: words.length && marks[0].index === 0 ? words : undefined })
      if (lines.length > 3000) throw new Error('В тексте слишком много строк')
    }
  }
  if (!lines.some(line => line.text)) return { timed: false, lines: plain.slice(0, 3000) }
  const compact: Line[] = []
  for (const line of lines.sort((a,b) => a.at - b.at)) {
    const prev = compact.at(-1)
    if (prev && prev.at === line.at) {
      if (line.text && prev.text !== line.text) {
        prev.text = [prev.text, line.text].filter(Boolean).join('\n')
        prev.words = undefined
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
export function lyricsfileLrc(raw: string): string {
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
    if (row.words.length && row.words.every(({ms, text}, i) =>
      ms != null && text != null && ms >= (row.words[i - 1]?.ms ?? 0)) &&
      row.words.map(w => w.text).join('').trim() === text.trim()) {
      text = row.words.map(w => '<' + stampMs(w.ms!) + '>' + w.text).join('')
      enhanced = true
    }
    lines.push('[' + stampMs(row.ms) + ']' + text)
  }
  return enhanced ? lines.join('\n') : ''
}

export type Recording = {
  id?: number; trackName: string; artistName: string; duration: number; albumName?: string
  hasWordSync?: boolean; hasSyncedLyrics?: boolean; hasPlainLyrics?: boolean
  instrumental?: boolean; syncedLyrics?: string | null; plainLyrics?: string | null; lyricsfile?: string
}
const clean = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\d]/gu, '')
const artistName = (s: string) => s.replace(/(?:\s*[-–—]\s*Topic|\s*vevo|\s+official(?:\s+channel)?)\s*$/i,'').trim()
const lead = (s: string) => artistName(s).split(/[,;]|\s(?:feat\.?|ft\.?|featuring|&|x)\s/i)[0].trim()
const artistKey = (s: string) => {
  const name = clean(lead(s))
  return name === 'ледигага' || name === 'лэдигага' ? 'ladygaga' : name
}
const base = (s: string) => s
  .replace(/\s*[(\[]\s*(?:(?:feat\.?|ft\.?|featuring|with)\s+[^\])]+|(?:official\s+)?(?:(?:music|lyric|lyrics)\s+)?(?:video|audio|visualizer|lyrics?|клип|аудио)(?:\s+(?:hd|4k))?|(?:\d{4}\s*)?remaster(?:ed)?(?:\s*\d{4})?|album version|main version|explicit|hd|4k)\s*[\])]/gi,'')
  .replace(/\s+(?:[-–—|]\s+)(?:(?:official\s+)?(?:music |lyric )?(?:video|audio|lyrics?)|(?:\d{4}\s*)?remaster(?:ed)?(?:\s*\d{4})?|spotify|youtube(?: music)?|яндекс музыка)$/i,'')
  .replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.+$/i, '').trim()
const splitTitle = /\s+[-–—|]\s+/
const generic = /^(?:youtube(?: music)?|spotify|яндекс музыка|yandex music)$/i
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
  if (r.hasWordSync || (r.lyricsfile && /^\s*words:\s*$/m.test(r.lyricsfile))) return 3
  if (r.hasSyncedLyrics || r.syncedLyrics) return 2
  if (r.hasPlainLyrics || r.plainLyrics) return 1
  return 0
}
function score(candidate: Recording, song: Song) {
  if (!valid(candidate) || !(timing(candidate) || candidate.instrumental)) return -1
  const rec = normalizeSong({title:candidate.trackName, artist:candidate.artistName, album:'',duration:0})
  if (!clean(song.title) || clean(rec.title) !== clean(song.title)) return -1
  if (song.artist && artistKey(rec.artist) !== artistKey(song.artist) &&
      !song.artist.split(/[,;]|\s(?:&|x)\s/i).some(a => artistKey(a) === artistKey(rec.artist))) return -1
  const diff = song.duration && candidate.duration ? Math.abs(candidate.duration - song.duration) : 0
  if (diff > 10) return -1
  const album = song.album && candidate.albumName && clean(song.album) === clean(candidate.albumName)
  const kind = timing(candidate)
  // Prefer a timed studio take within two seconds. A long radio edit or a remix
  // with the same base title must not beat a closely timed recording.
  return 45 + [0, 3, 17, 26][kind] - diff * 2 - (diff > 3 ? 10 : 0) +
    (album ? 6 : 0) + (clean(rec.artist) === clean(song.artist) ? 2 : 0)
}
function valid(value: Recording) {
  return !!value && typeof value.trackName === 'string' && typeof value.artistName === 'string' &&
    (value.albumName == null || typeof value.albumName === 'string') &&
    (value.duration == null || Number.isFinite(value.duration)) &&
    (value.id == null || (Number.isSafeInteger(value.id) && value.id > 0))
}
export function rank(matches: Recording[], song: Song) {
  const normalized = normalizeSong(song)
  return matches.map(m => ({m, score:score(m,normalized)})).filter(a => a.score >= 0)
    .sort((a,b) => b.score - a.score).map(item => item.m)
}
function extract(track?: Recording): Result {
  if (!track) return {text:'',instrumental:false}
  const enhanced = track.lyricsfile && track.hasWordSync !== false ? lyricsfileLrc(track.lyricsfile) : ''
  for (const text of [enhanced, track.syncedLyrics, track.plainLyrics]) {
    if (typeof text !== 'string' || !text.trim() || text.length > 200000) continue
    try { if (parseLyrics(text).lines.length) return { text, instrumental:false } } catch { /* try the next format */ }
  }
  return {text:'',instrumental:!!track.instrumental}
}
export function bestMatch(matches: Recording[], song: Song) {
  return extract(rank(matches,song)[0])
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
      ...options, signal, headers:{'Lrclib-Client':'VITRA v0.2.13 (http://tauri.localhost/)'},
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
  return data.filter(valid).filter((r: Recording) => timing(r) || r.instrumental).slice(0,20)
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
export async function fetchLyrics(input: Song, signal: AbortSignal): Promise<Result> {
  const song = normalizeSong(input)
  const query = new URLSearchParams({track_name:song.title})
  if (song.artist) query.set('artist_name', lead(song.artist))
  let matches = rank(await search(query,signal), song)
  if (!matches.length || timing(matches[0]) < 2) {
    const more = await searchCatalog([song.artist, song.title].filter(Boolean).join(' '),signal)
      .catch(e => { if (!matches.length || signal.aborted) throw e; return [] })
    matches = rank([...matches, ...more], song)
  }
  if (!song.artist && new Set(matches.map(m => artistKey(m.artistName))).size > 1) return extract()
  const tried = new Set<number>()
  for (const match of matches) {
    if (match.id && tried.has(match.id)) continue
    if (match.id) tried.add(match.id)
    const result = await readRecording(match,signal)
    if (result.text || result.instrumental) return result
    if (tried.size >= 2) break
  }
  return extract()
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
