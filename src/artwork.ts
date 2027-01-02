import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { android, invoke } from './playerPlatform'
import { artistKey, normalizeSong, type Song } from './lyrics'
import type { Media, PlaylistTrack } from './media'
import { exactCoverMatch, sameArt, corroboratedCover, preferHD, spotifyFrameCrop, matchesSpotifyFrame, verifiedSpotifyImage } from './artworkPolicy'
import { cacheVersion, cacheBudget, validCachedCover, evictedCoverKeys } from './artworkCachePolicy'

type Origin = 'Windows' | 'Android' | 'iTunes' | 'Deezer' | 'Spotify' | 'Свой файл'
const localOrigin = android ? 'Android' : 'Windows'
const mismatchMessage = 'В каталоге другая обложка. Оставили версию ' + localOrigin + '.'
type Art = { blob: Blob; url: string; width: number; height: number; side: number; origin: Origin; sample: Uint8ClampedArray; mini: string; promoCrop?: Uint8ClampedArray }
const limit = 12 * 1024 * 1024

// Keep the original bytes intact for the disk cache.
async function decode(blob: Blob, origin: Origin): Promise<Art> {
  if (!blob.size || blob.size > limit) throw new Error('size')
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const { naturalWidth: width, naturalHeight: height } = img
    if (!width || !height || width > 8192 || height > 8192 ||
        (['iTunes','Deezer','Spotify'].includes(origin) && Math.max(width,height)/Math.min(width,height) > 1.5)) throw new Error('dimensions')
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 8
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, 8, 8)
    const sample = ctx.getImageData(0,0,8,8).data
    const side = Math.min(width,height)
    let promoCrop: Uint8ClampedArray | undefined
    if (origin === 'Windows' && side >= 150 && Math.abs(width-height) <= side*.025) {
      canvas.width = canvas.height = 32
      ctx.drawImage(img,0,0,32,32)
      if (spotifyFrameCrop(ctx.getImageData(0,0,32,32).data)) {
        canvas.width = canvas.height = 8
        // Use the central album region only for verification, never for output.
        ctx.drawImage(img,width*.11,0,side*.78,side*.78,0,0,8,8)
        promoCrop = ctx.getImageData(0,0,8,8).data
      }
    }
    canvas.width = canvas.height = 80
    ctx.drawImage(img,(width-side)/2,(height-side)/2,side,side,0,0,80,80)
    return { url, width, height, side, origin, sample, promoCrop, mini:canvas.toDataURL('image/jpeg',.84), blob }
  } catch (e) {
    URL.revokeObjectURL(url)
    throw e
  }
}

type CachedCover = {
  blob: Blob; origin: Origin; version: number; created: number; saved: number;
  corroborated?: boolean; spotifyImage?: string
}

async function coverDatabase(database: string) {
  return new Promise<IDBDatabase>((resolve,reject) => {
    const open = indexedDB.open(database,1)
    open.onupgradeneeded = () => {
      const table = open.result.createObjectStore('covers')
      if (database === 'vitra-hd') table.createIndex('saved','saved')
    }
    open.onsuccess = () => resolve(open.result)
    open.onerror = () => reject(open.error)
  })
}

// Manual artwork is in a separate database and never expires or gets evicted.
async function stored(key: string, value?: Blob | null): Promise<Blob | undefined> {
  const db = await coverDatabase('vitra-art')
  try {
    return await new Promise<Blob | undefined>((resolve,reject) => {
      const tx = db.transaction('covers',value === undefined ? 'readonly' : 'readwrite')
      const table = tx.objectStore('covers')
      const read = value === undefined ? table.get(key) : undefined
      if (value) table.put(value,key)
      if (value === null) table.delete(key)
      tx.oncomplete = () => resolve(read?.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally { db.close() }
}

let cacheSwept = false
async function autoCover(key: string, value?: CachedCover | null): Promise<CachedCover | undefined> {
  const db = await coverDatabase('vitra-hd')
  try {
    return await new Promise<CachedCover | undefined>((resolve,reject) => {
      const tx = db.transaction('covers','readwrite')
      const table = tx.objectStore('covers')
      const now = Date.now()
      let result: CachedCover | undefined, swept = false
      const prune = () => {
        swept = true
        // Keep blob handles, not decoded pixel data, while walking stored covers.
        const items: {key: IDBValidKey; value: CachedCover}[] = []
        const scan = table.openCursor()
        scan.onsuccess = () => {
          const row = scan.result
          if (row) { items.push({key:row.primaryKey,value:row.value}); row.continue() }
          else for (const old of evictedCoverKeys(items,cacheBudget(android),now)) table.delete(old)
        }
      }
      if (value) { table.put(value,key); prune() }
      else if (value === null) table.delete(key)
      else {
        const read = table.get(key)
        read.onsuccess = () => {
          if (!validCachedCover(read.result,now)) { if (read.result) table.delete(key); if (!cacheSwept) prune(); return }
          result = {...read.result,saved:now}
          table.put(result,key)
          if (!cacheSwept) prune()
        }
      }
      tx.oncomplete = () => { if (swept) cacheSwept = true; resolve(result) }
      tx.onabort = () => reject(tx.error)
    })
  } finally { db.close() }
}

// RemoteViews runs outside the WebView and cannot access its IndexedDB.
async function widgetCover(key: string, file: File | null) {
  let thumbnail = ''
  if (file) {
    const bitmap = await createImageBitmap(file,{resizeWidth:192,resizeHeight:192})
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 192
    canvas.getContext('2d')!.drawImage(bitmap,0,0)
    bitmap.close()
    thumbnail = canvas.toDataURL('image/jpeg',.9).split(',')[1]
  }
  await invoke('widget_cover',{track:JSON.parse(key),thumbnail})
}

const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
const albumKey = (s: string) => norm(s.replace(/\s+-\s+(single|ep)$/i,''))
const request = { credentials:'omit', referrerPolicy:'no-referrer' } as const
const target = 1200
type Release = Song & { hash: string }
type Candidate = { url: string; exact: boolean }

function matches(song: Song, row: Song, thumbnail: boolean) {
  if (typeof row.title !== 'string' || typeof row.artist !== 'string') return false
  const candidate = normalizeSong(row)
  if (norm(candidate.title) !== norm(song.title)) return false
  const delta = Number.isFinite(row.duration) ? Math.abs(song.duration - row.duration) : Infinity
  const sameAlbum = !!song.album && typeof row.album === 'string' && albumKey(song.album) === albumKey(row.album)
  if ((song.album ? sameAlbum && (thumbnail || (norm(song.album) === norm(row.album) && (!song.duration || delta <= 5))) : !song.duration || delta <= 5)
      && norm(candidate.artist) === norm(song.artist)) return true
  // Services can credit featured artists differently or put the service name
  // in the album field. Only allow these candidates with a visual reference.
  const placeholder = /^(яндекс[ .]?музыка|yandex[ .]?music)$/i.test(song.album.trim())
  return thumbnail && (!song.album || sameAlbum || placeholder) && song.duration > 0 && delta <= 3 &&
    !!artistKey(song.artist) && artistKey(candidate.artist) === artistKey(song.artist)
}

async function apple(song: Song, term: string, country: string, signal: AbortSignal, thumbnail: boolean, small = false, reference = song) {
  const query = new URLSearchParams({term, media:'music', entity:'song', limit:'12', country})
  const result = await fetch('https://itunes.apple.com/search?' + query, {...request,signal})
  if (!result.ok) throw new Error('search')
  const {results} = await result.json()
  const covers: Candidate[] = []
  for (const row of results) {
    if (typeof row?.artworkUrl100 !== 'string' || !URL.canParse(row.artworkUrl100)) continue
    const metadata = {title:row.trackName,artist:row.artistName,album:row.collectionName,duration:row.trackTimeMillis/1000}
    if (!matches(song,metadata,thumbnail)) continue
    const url = new URL(row.artworkUrl100)
    if (!/^https:\/\/is\d+-ssl\.mzstatic\.com$/.test(url.origin) || !url.pathname.startsWith('/image/thumb/')) continue
    if (!small) url.pathname = url.pathname.replace(/\/100x100bb\.jpg$/, '/1200x1200bb.jpg')
    covers.push({url:url.href,exact:exactCoverMatch(reference,metadata)})
  }
  return covers
}

async function deezer(song: Song, term: string, thumbnail: boolean, size = 1200, reference = song) {
  const rows = await invoke<Release[]>('deezer_covers',{term})
  return rows.filter(row => /^[a-f0-9]{32}$/i.test(row.hash) && matches(song,row,thumbnail))
    .map(row => ({url:'https://cdn-images.dzcdn.net/images/cover/' + row.hash + '/' + size + 'x' + size + '-000000-100-0-0.jpg',exact:exactCoverMatch(reference,row)}))
}

async function download(url: string, origin: Origin, signal: AbortSignal) {
  const response = await fetch(url,{...request,signal})
  if (!response.ok || Number(response.headers.get('content-length')) > limit || !response.headers.get('content-type')?.startsWith('image/')) throw new Error('image')
  const body = response.body
  if (!body) throw new Error('image')
  const reader = body.getReader()
  const pieces: Uint8Array<ArrayBuffer>[] = []
  let total = 0
  try {
    while (true) {
      const {done,value} = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > limit) { await reader.cancel(); throw new Error('size') }
      pieces.push(new Uint8Array(value))
    }
  } finally { reader.releaseLock() }
  return decode(new Blob(pieces,{type:response.headers.get('content-type')!}),origin)
}

const minis = new Map<string,string>()
function miniKey(source:string, track:PlaylistTrack) {
  const artist = /spotify/i.test(source) ? track.artist.split(/[,;&]/)[0].trim() : track.artist
  return JSON.stringify([source,artist,track.title])
}
function remember(key:string, mini:string) {
  minis.delete(key)
  minis.set(key,mini)
  if (minis.size > 110) minis.delete(minis.keys().next().value!)
}

async function catalogMini(track:PlaylistTrack, signal:AbortSignal) {
  if (!android && track.image && /^[a-f0-9]{40}$/i.test(track.image)) {
    try {
      const art = await download('https://i.scdn.co/image/'+track.image,'Spotify',signal)
      URL.revokeObjectURL(art.url)
      return art.mini
    } catch { /* Older or unavailable Spotify images fall back to the catalogs. */ }
  }
  const song = normalizeSong({...track,album:track.album ?? '',duration:track.duration ?? 0})
  if (!norm(song.artist) || !norm(song.title)) return
  const term = (song.artist+' '+song.title).slice(0,240)
  const country = /[а-яё]/i.test(term) ? 'ru' : 'us'
  for (const backup of [false,true]) {
    if (signal.aborted) return
    try {
      const [candidate] = backup ? await deezer(song,term,false,100) : await apple(song,term,country,signal,false,true)
      if (!candidate || signal.aborted) continue
      const art = await download(candidate.url,backup ? 'Deezer' : 'iTunes',signal)
      URL.revokeObjectURL(art.url)
      return art.mini
    } catch { /* Missing artwork must not block selecting a track. */ }
  }
}

export function usePlaylistArt(source:string | undefined, tracks:(PlaylistTrack | undefined)[], online:boolean) {
  const [,refresh] = useState(0)
  // Polls create new objects even when the queue hasn't moved.
  const identity = source && JSON.stringify(tracks)
  useEffect(() => {
    if (!source) return
    const pending = new Map<string,PlaylistTrack>()
    for (const track of tracks) {
      if (!track) continue
      const key = miniKey(source,track)
      if (!minis.has(key)) pending.set(key,track)
    }
    if (!pending.size) return
    const ctl = new AbortController()
    const accept = (key:string, mini?:string) => {
      if (ctl.signal.aborted || !mini || !pending.delete(key) || minis.has(key)) return
      remember(key,mini)
      refresh(n=>n+1)
    }
    // The Windows widget may have heard these songs before the player opened.
    const channel = !android ? new BroadcastChannel('vitra-queue-art') : null
    if (channel) {
      channel.onmessage = ({data}) => accept(data.key,data.mini)
    }
    pending.forEach(async (track,key) => {
      channel?.postMessage({key})
      const {hasIcon,queueId,title,artist} = track
      if (android && hasIcon && queueId) {
        const jpg = await invoke<string>('queue_art',{source,queueId,title,artist}).catch(()=>'')
        if (jpg) accept(key,'data:image/jpeg;base64,'+jpg)
      }
      if (online && !minis.has(key) && !ctl.signal.aborted) {
        accept(key,await catalogMini(track,AbortSignal.any([ctl.signal,AbortSignal.timeout(5500)])))
      }
    })
    return () => { ctl.abort(); channel?.close() }
  },[source,identity,online])
  return (track:PlaylistTrack) => source ? minis.get(miniKey(source,track)) : undefined
}

export function useArtwork(media: Media | null, fake: boolean, online: boolean) {
  const [revision, refresh] = useState(0)
  const [current, display] = useState<{id:string; art?:Art; message:string}>()
  const key = media && !fake && media.title ? JSON.stringify([media.artist,media.title,media.album]) : ''
  const id = !key ? '' : JSON.stringify([media?.source,key,media?.trackId,media?.isrc,media?.releaseKind])
  const eligible = online && !!key
  const bridgeImage = !android && eligible ? verifiedSpotifyImage(media) : undefined
  const bridgeUpdate = useRef<(image: string) => void>(()=>{})
  // Late credits and duration updates should improve retries without resetting the artwork.
  const latestSong = useEffectEvent(() => media)
  useEffect(() => {
    if (!key) return
    const channel = new BroadcastChannel('vitra-art')
    channel.onmessage = e => { if (e.data === key) refresh(n => n+1) }
    return () => channel.close()
  },[key])

  useEffect(() => {
    if (!media || !id) { display(undefined); return }
    display(undefined)
    const song = media
    const ctl = new AbortController()
    const urls = new Set<string>()
    let stopped = false, retry = 0, lookup = 0
    let win: Art | undefined, hd: Art | undefined, original: Art | undefined, message = ''
    let originalImage = '', directPending = '', ready = false, searching = false
    let corroborated = false
    const spotify = !android && /spotify/i.test(song.source)
    const bestLocal = () => original && (!win || original.side >= win.side || !sameArt(original,win)) ? original : win
    const canUseHD = () => !!hd && preferHD(bestLocal(),hd,corroborated && !original)
    const retain = (art: Art) => {
      if (stopped) { URL.revokeObjectURL(art.url); return false }
      urls.add(art.url)
      return true
    }
    function choose() {
      if (stopped) return
      const useHD = canUseHD()
      display({id,art:useHD ? hd : bestLocal(),message:!original && hd && win && !useHD && hd.side > win.side
        ? mismatchMessage : message})
    }
    function cache(art: Art, verified: boolean) {
      if (art.side < 600 || stopped) return
      const now = Date.now()
      void autoCover(id,{blob:art.blob,origin:art.origin,created:now,saved:now,version:cacheVersion,
        corroborated:verified,spotifyImage:originalImage || undefined}).catch(()=>{})
    }
    async function direct(image: string) {
      if (!ready || stopped || directPending || originalImage === image) return
      directPending = image
      try {
        const art = await download('https://i.scdn.co/image/'+image,'Spotify',
          AbortSignal.any([ctl.signal,AbortSignal.timeout(5500)]))
        if (stopped || verifiedSpotifyImage(latestSong()) !== image) { URL.revokeObjectURL(art.url); return }
        if (!retain(art)) return
        original = art
        originalImage = image
        if (!hd || !sameArt(art,hd) || hd.side < art.side) hd = art
        corroborated = true
        message = ''
        cache(hd,true)
        choose()
      } catch { /* Continue with public catalogs. */ }
      finally {
        directPending = ''
        const latest = verifiedSpotifyImage(latestSong())
        if (!stopped && latest && latest !== image) void direct(latest)
      }
    }
    bridgeUpdate.current = image => { void direct(image) }
    async function find(attempt = 0) {
      if (searching) return
      searching = true
      try { await search(attempt) } finally { searching = false }
    }
    async function search(attempt: number) {
      const song = latestSong()
      if (!song || stopped) return
      const image = spotify ? verifiedSpotifyImage(song) : undefined
      if (image) await direct(image)
      if (stopped) return
      const track = normalizeSong(song)
      const term = (track.artist + ' ' + track.title).slice(0,240)
      const checkSpotify = spotify && !!song.album.trim() && song.duration > 0
      let checkedLocal = false
      const enough = () => stopped || checkedLocal || (!!original && (bestLocal()?.side ?? 0) >= target) || (!checkSpotify && (win?.side ?? 0) > target) ||
        (canUseHD() && ((!original && corroborated) || hd!.side >= target))
      if (enough()) return
      if (!norm(track.artist) || !norm(track.title)) {
        message = 'Для поиска нужны название трека и исполнитель.'
        choose()
        return
      }
      message = 'Ищем крупную обложку…'
      choose()
      const russian = /[а-яё]/i.test(term) || /yandex|яндекс/i.test(song.source)
      const visited = new Set<string>()
      let mismatch = false, searched = false
      const alternatives: Parameters<typeof corroboratedCover>[1] = []
      // Give each source its own deadline so a stalled Apple request can't
      // consume the fallback's time. Never reuse results after a track change.
      for (const source of (russian ? ['ru','us','deezer'] : ['us','ru','deezer'])) {
        if (enough()) break
        const signal = AbortSignal.any([ctl.signal,AbortSignal.timeout(5500)])
        const backup = source === 'deezer'
        try {
          const hasReference = !!(original ?? win)
          const candidates = backup ? await deezer(track,term,hasReference,1200,song) : await apple(track,term,source,signal,hasReference,false,song)
          searched = true
          for (const {url,exact} of [...new Map(candidates.map(candidate => [candidate.url,candidate])).values()].sort((a,b)=>Number(b.exact)-Number(a.exact)).slice(0,2)) {
            if (enough() || signal.aborted) break
            if (visited.has(url)) continue
            visited.add(url)
            const art = await download(url,backup ? 'Deezer' : 'iTunes',signal).catch(() => undefined)
            if (!art) continue
            let confirmed = false
            const referenceArt = original ?? win
            if (referenceArt && !sameArt(referenceArt,art)) {
              mismatch = true
              if (checkSpotify && !original && exact && art.side >= 600) {
                const sample = {side:art.side,sample:art.sample,origin:backup ? 'Deezer' as const : 'iTunes' as const}
                confirmed = !!win && matchesSpotifyFrame(win,art) || corroboratedCover(sample,alternatives)
                alternatives.push(sample)
              }
              if (!confirmed) {
                URL.revokeObjectURL(art.url)
                continue
              }
            }
            if (!confirmed && !original && win && win.side > target && sameArt(win,art)) checkedLocal = true
            if (!confirmed && (art.side < (referenceArt?.side ?? 0) || (hd && art.side <= hd.side && canUseHD()))) {
              URL.revokeObjectURL(art.url)
              continue
            }
            if (!retain(art)) return
            hd = art
            corroborated = confirmed || !!original
            if (referenceArt || exact) cache(art,corroborated)
            choose()
          }
        } catch { /* Try the next catalog on errors or timeouts. */ }
      }
      const delay = [2000,5000,10000][attempt]
      if (!enough() && delay && (!hd || hd.side < 600 || (win && !canUseHD()))) {
        lookup = window.setTimeout(() => find(attempt+1),delay)
      }
      message = hd || enough() ? '' : mismatch ? mismatchMessage
        : searched ? 'Подходящей крупной обложки не нашлось.' : 'Не удалось подключиться к каталогам.'
      choose()
    }
    async function read(attempt: number) {
      try {
        const bytes = await invoke<ArrayBuffer>('media_art',{source:song.source,title:song.title,artist:song.artist,album:song.album})
        if (stopped) return
        if (bytes.byteLength) {
          const art = await decode(new Blob([bytes]),localOrigin)
          if (!retain(art)) return
          if (!win || art.side > win.side || (art.side === win.side && !sameArt(art,win))) {
            win = art
            choose()
            // If Windows metadata arrived after an unverified catalog image,
            // recheck rather than leaving a promo frame on a finished lookup.
            if (eligible && hd && !canUseHD() && !searching) {
              clearTimeout(lookup)
              lookup = window.setTimeout(find,100)
            }
          } else {
            urls.delete(art.url)
            URL.revokeObjectURL(art.url)
          }
        }
      } catch { /* Metadata can precede the stream. Retry below. */ }
      if (!stopped && attempt < 2 && (!win || win.side < 600)) {
        retry = window.setTimeout(() => read(attempt+1),1500*(attempt+1))
      }
    }
    async function start() {
      if (key) {
        try {
          const file = await stored(key)
          if (stopped) return
          if (file) {
            const art = await decode(file,'Свой файл')
            if (retain(art)) display({id,art,message:''})
            return
          }
        } catch { /* A missing or unreadable local file must not block playback. */ }
      }
      if (stopped) return
      if (eligible) {
        try {
          const cached = await autoCover(id)
          if (stopped) return
          if (cached && ['iTunes','Deezer','Spotify'].includes(cached.origin) && (!cached.spotifyImage || !bridgeImage || cached.spotifyImage === bridgeImage)) {
            const art = await decode(cached.blob,cached.origin)
            if (!retain(art)) return
            hd = art
            corroborated = spotify && cached.corroborated === true
            originalImage = spotify ? cached.spotifyImage ?? '' : ''
            if (originalImage) original = art
            choose()
          }
        } catch { /* A missing or unreadable cache must not block network lookup. */ }
      }
      if (stopped) return
      ready = true
      void read(0)
      if (eligible) lookup = window.setTimeout(find,850)
    }
    void start()
    return () => {
      stopped = true
      bridgeUpdate.current = ()=>{}
      ctl.abort()
      clearTimeout(retry)
      clearTimeout(lookup)
      urls.forEach(url => URL.revokeObjectURL(url))
    }
  },[id,key,revision,eligible])
  useEffect(() => { if (bridgeImage) bridgeUpdate.current(bridgeImage) },[bridgeImage,id])

  async function save(file: File | null) {
    if (!key) return
    if (file) {
      if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > limit)
        throw new Error('Выберите JPG, PNG или WebP до 12 МБ.')
      const art = await decode(file,'Свой файл').catch(() => { throw new Error('Не удалось прочитать изображение.') })
      URL.revokeObjectURL(art.url)
    }
    await stored(key,file).catch(() => { throw new Error('Не удалось сохранить обложку в профиле VITRA.') })
    if (android) await widgetCover(key,file).catch(() => { /* Keep the media session cover in the widget. */ })
    const channel = new BroadcastChannel('vitra-art')
    channel.postMessage(key)
    channel.close()
  }
  const active = current?.id === id ? current : undefined
  useEffect(() => {
    if (media && active?.art) remember(miniKey(media.source,media),active.art.mini)
  },[id,active?.art])
  useEffect(() => {
    if (android || fake) return
    const channel = new BroadcastChannel('vitra-queue-art')
    channel.onmessage = ({data}) => {
      const mini = minis.get(data.key)
      if (!data.mini && mini) channel.postMessage({key:data.key,mini})
    }
    return () => channel.close()
  },[fake])
  return { art:active?.art, cover:active?.art?.url || '/sundown.png', message:active?.message, save, canSave:!!key }
}
