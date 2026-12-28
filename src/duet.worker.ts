import { artistNames, layout, type DuetInput } from './duet'
import { normalizeSong } from './lyrics'

// The optional catalogue is searched locally. Only a public file ID is sent
// to GitHub. Keep one dated copy, not a separate index per track.
const base = 'https://raw.githubusercontent.com/amll-dev/amll-ttml-db/refs/heads/main/'
const index = base + 'metadata/raw-lyrics-index.jsonl'
const day = 86400000
async function download(url: string, limit: number) {
  const response = await fetch(url,{signal:AbortSignal.timeout(9000), credentials:'omit',
    referrerPolicy:'no-referrer',redirect:'error'})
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
  const saved = await cache?.match(index).catch(()=>undefined)
  if (saved && Date.now()-Number(saved.headers.get('saved'))<7*day) return saved.text()
  const data = await download(index, 5000000)
  if (!data.startsWith('{')) throw Error()
  await cache?.put(index,new Response(data,{headers:{saved:String(Date.now())}})).catch(()=>{})
  return data
}
const clean = (s: string) => s.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
async function communityFile(input: DuetInput) {
  const artists = artistNames(input.song,input.recording)
  if (artists.size < 2) return
  const title = clean(normalizeSong(input.song).title)
  const entries = (await catalogue()).split('\n')
  for (let i=entries.length-1;i>=0;i--) {
    const row = entries[i]
    if (!row || !clean(row).includes(title)) continue
    try {
      const {metadata,rawLyricFile} = JSON.parse(row)
      const info = new Map<string,string[]>(metadata)
      if (!info.get('musicName')?.some(s=>clean(s)===title)) continue
      const names = new Set(info.get('artists')?.map(clean))
      if (names.size!==artists.size || ![...artists.keys()].every(id=>names.has(id))) continue
      if (/^\d+-\d+-[a-f0-9]{8}\.ttml$/.test(rawLyricFile)) return download(base+'raw-lyrics/'+rawLyricFile,512000)
    } catch { /* Skip malformed catalogue rows. */ }
  }
}

self.onmessage = async ({data}:{data:{input:DuetInput; community:boolean}}) => {
  try {
    const result = layout(data.input)
    if (!result && data.community && !data.input.reference) {
      const xml = await communityFile(data.input)
      if (xml) { self.postMessage({xml}); return }
    }
    self.postMessage({result})
  } catch { self.postMessage({failed:true}) }
}
