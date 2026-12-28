import type { Sheet } from './lyrics'

type Target = 'ru' | 'en'
type Source = 'auto' | 'ru'
export type TranslationLanguage = 'off' | Target
export type Translations = ReadonlyMap<string, string>

// Keep translations separate from the localStorage quota used by imported lyrics.
// The in-memory copy also works when the WebView can't open or write IndexedDB.
type Cache = { entries: Map<string, string>; db?: IDBDatabase }
const caches: Partial<Record<Target, Promise<Cache>>> = {}
function openCache(target: Target): Promise<Cache> {
  return new Promise<Cache>((resolve, reject) => {
    const request = indexedDB.open('vitra-translations', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('lines')
    request.onerror = request.onblocked = reject
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      const read = db.transaction('lines').objectStore('lines').get(target)
      read.onsuccess = () => resolve({db, entries:read.result instanceof Map ? read.result : new Map()})
      read.onerror = reject
    }
  }).catch(() => ({entries:new Map()}))
}

function saveCache({db, entries}: Cache, target: Target) {
  while (entries.size > 1500) entries.delete(entries.keys().next().value!)
  try {
    db?.transaction('lines','readwrite').objectStore('lines').put(entries,target)
  } catch { /* The translations remain available for this session. */ }
}

function sourceFor(text: string, target: Target): Source | undefined {
  if (text.length > 1500 || /^\[.*\]$/.test(text)) return
  if (target === 'ru') return /[a-z]/i.test(text) ? 'auto' : undefined
  if (!/[а-яё]/i.test(text)) return
  // Auto-detection mistakes short Russian lines like «Свет» for Macedonian.
  // Leave longer or mixed-script lines to the per-line language detector.
  const letters = text.replace(/[^\p{L}]/gu,'')
  return /^[а-яё]{1,16}$/i.test(letters) ? 'ru' : 'auto'
}

function* batches(pending: Map<Source, Set<string>>) {
  for (const [source, lines] of pending) {
    let batch: string[] = [], length = 0
    for (const line of lines) {
      if (batch.length === 24 || length + line.length > 3000) {
        yield {source,batch}
        batch = []
        length = 0
      }
      batch.push(line)
      length += line.length
    }
    if (batch.length) yield {source,batch}
  }
}

async function request(lines: string[], source: Source, target: Target, signal: AbortSignal) {
  // Each q gets its own detected language and response. Joining lines into a
  // paragraph can merge cues or make the dominant language override the others.
  const body = new URLSearchParams()
  for (const text of lines) body.append('q',text)
  const url = 'https://translate.googleapis.com/translate_a/t?client=gtx&sl=' + source + '&tl=' + target + '&dt=t'
  const response = await fetch(url, {
    method:'POST', body, credentials:'omit', referrerPolicy:'no-referrer', redirect:'error',
    signal:AbortSignal.any([signal, AbortSignal.timeout(8000)]),
  })
  if (!response.ok) throw Error('Перевод недоступен')
  const rows: unknown = await response.json()
  if (!Array.isArray(rows) || rows.length !== lines.length) return []
  return rows.map((row): string => {
    if (source === 'ru') return typeof row === 'string' ? row : ''
    return Array.isArray(row) && typeof row[0] === 'string' && row[1] === (target === 'ru' ? 'en' : 'ru')
      ? row[0] : ''
  })
}

export async function translateLyrics(sheet: Sheet, target: Target, active: number, signal: AbortSignal,
  publish: (result: Translations) => void) {
  const cache = await (caches[target] ??= openCache(target))
  if (signal.aborted) return
  const result = new Map<string,string>()
  const pending = new Map<Source, Set<string>>()
  // Start near the playhead even when the player opens halfway through a song.
  const start = Math.max(0, active - 2)
  for (let i = 0; i < sheet.lines.length; i++) {
    const line = sheet.lines[(start + i) % sheet.lines.length]
    for (const text of line.text.split('\n')) {
      const source = sourceFor(text,target)
      if (!source) continue
      const saved = cache.entries.get(text)
      if (saved) { result.set(text,saved); continue }
      if (!pending.has(source)) pending.set(source,new Set())
      pending.get(source)!.add(text)
    }
  }
  if (result.size) publish(new Map(result))
  for (const {source,batch} of batches(pending)) {
    if (signal.aborted) return
    const rows = await request(batch,source,target,signal)
    if (signal.aborted) return
    const previous = result.size
    rows.forEach((row,index) => {
      const text = batch[index]
      const translated = row.trim().replace(/^\(([^()]*)\)$/, '$1').trim()
      if (translated.length > 3000 || translated.toLowerCase() === text.toLowerCase()) return
      if (target === 'ru' ? !/[а-яё]/i.test(translated) : !/[a-z]/i.test(translated)) return
      cache.entries.set(text,translated)
      result.set(text,translated)
    })
    if (result.size !== previous) {
      publish(new Map(result))
      saveCache(cache,target)
    }
  }
}
