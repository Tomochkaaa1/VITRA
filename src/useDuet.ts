import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {corrected, distinct, readCorrections, type Corrections} from './vocalLayout'
import {artistNames, creditsForSong, type DuetInput, type Layout} from './duet'
import {vocalReferences, type RecordingInfo, type Sheet} from './lyrics'
import type {Playback} from './media'
import {report, type Widget} from './model'

// TTML is a transcript for comparison only. Ignore its timing, translations
// and styling. Never insert nodes from the file into the application DOM.
export function ttmlReference(xml: string) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error()
  const root = new DOMParser().parseFromString(xml,'application/xml')
  if (root.querySelector('parsererror') || root.documentElement.localName!=='tt') throw Error()
  const names = new Map<string,string>()
  for (const agent of root.getElementsByTagNameNS('*','agent')) {
    const id = agent.getAttribute('xml:id')
    const name = agent.getElementsByTagNameNS('*','name')[0]?.textContent?.trim()
    if (id && (!name || /^[^\r\n[\]:]{1,72}$/.test(name))) names.set(id,name || 'Голос '+(names.size+1))
  }
  const lines: string[] = []
  for (const p of root.getElementsByTagNameNS('*','p')) {
    const voice = (node:Element) => {
      const ids = (node.getAttribute('ttm:agent') || '').trim().split(/\s+/)
      return ids.every(id=>names.has(id)) ? ids.map(id=>names.get(id)).join(' & ') : ''
    }
    const add = (node: Element, background: boolean) => {
      const text = node.textContent?.replace(/\s+/g,' ').trim()
      if (!text) return
      const label = voice(node)
      lines.push('['+(background ? 'Background' : 'Vocal')+(label ? ': '+label : '')+']',text)
    }
    const bg: Element[] = []
    for (const span of [...p.getElementsByTagNameNS('*','span')]) {
      const role = span.getAttribute('ttm:role')
      if (role === 'x-bg') bg.push(span)
      if (role === 'x-bg' || role === 'x-translation' || role === 'x-roman') span.remove()
    }
    add(p,false)
    for (const span of bg) add(span,true)
    if (lines.length > 6000) throw Error()
  }
  return lines.join('\n')
}

const day = 86400000
function read(key:string) {
  try { return localStorage.getItem(key) || '' } catch { return '' }
}
async function cacheKey(value:string,prefix='duet:6:') {
  if (!crypto.subtle) return ''
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))
  return prefix+Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
}
function save(key:string, result:Layout | null, ttl:number) {
  if (!key) return
  try {
    const value = JSON.stringify({result,until:Date.now()+ttl})
    if (value.length > 180000) return
    const recent: string[] = JSON.parse(read('duet-recent') || '[]')
    const keys = [key,...recent.filter(k=>k!==key)]
    for (const old of keys.slice(30)) if (/^duet:[1-6]:[0-9a-f]{64}$/.test(old)) localStorage.removeItem(old)
    localStorage.setItem(key,value)
    localStorage.setItem('duet-recent',JSON.stringify(keys.slice(0,30)))
  } catch { /* Playback is independent of the cache quota. */ }
}

type Lyrics = {key:string; sheet:Sheet; text?:string; recording?:RecordingInfo}
export function useDuet(player:Playback, lyrics:Lyrics, settings:Widget, visible:boolean) {
  const {identity,media,fake} = player
  const {sheet,key,text,recording} = lyrics
  const fileKey = 'vocal-file:'+key
  const [revision,refresh] = useState(0)
  const [state,set] = useState<{sheet:Sheet; identity:string; duration:number; layout:Layout | null; custom:boolean}>()
  const enabled = visible && !!text && !fake && settings.duetMode!=='off'
  const online = !!settings.onlineLyrics && !!recording?.id
  const community = !!settings.duetCommunity && online
  const duration = Math.round(media?.duration || 0)
  const song=useMemo(()=>media && ({
    artist:media.artist,title:media.title,album:media.album,duration,source:media.source,
    trackId:media.trackId,isrc:media.isrc,albumArtist:media.albumArtist,artists:media.artists
  }),[identity,duration])
  const [manual,setManual]=useState<{id:string;sheet:Sheet; song:typeof song; edits:Corrections}>()
  const current = useRef(identity)
  current.current = identity
  // Corrections are durable and independent of network consent, catalogue
  // revisions, label visibility, the reference file and automatic cache expiry.
  useEffect(()=>{
    if (!enabled || !song) return
    let cancelled=false
    const version=sheet.lines.map(l=>[l.at,(l.parts || [l]).map(p=>p.text)])
    const data=[key,song.trackId && [song.source,song.trackId],song.isrc,duration,recording?.id,version]
    void cacheKey(JSON.stringify(data),'duet-edits:1:').then(id=>{
      if (!cancelled && id) setManual({id,sheet,song,edits:readCorrections(read(id),sheet)})
    }).catch(()=>{ if (!cancelled) report('Не удалось открыть сохранённые партии.') })
    return ()=>{cancelled=true}
  },[enabled,song,key,sheet,duration,recording?.id])
  useEffect(()=>{
    if (!enabled || !song) { set(undefined); return }
    const reference = read(fileKey)
    const input:DuetInput = {sheet,recording,reference,song}
    const controller = new AbortController()
    let active = true, worker: Worker | undefined
    let previous:Layout|null=null
    function finish(layout:Layout | null) {
      worker?.terminate()
      if (active) set({identity,duration,sheet,layout,custom:!!reference})
    }
    async function run() {
      // Include only this song's built-in credits. Corrections invalidate older
      // assignments without expiring unrelated lookups or a user's own file.
      const credits = reference ? [] : creditsForSong(input.song)
      const cache = await cacheKey(JSON.stringify([input.song,recording,text,reference,online,community,...credits])).catch(()=>'')
      if (!active) return
      try {
        const saved = JSON.parse(read(cache) || 'null')
        const value=saved?.result
        const valid=value && Array.isArray(value.order) && value.attribution?.length===sheet.lines.length &&
          value.rows?.length===sheet.lines.length && sheet.lines.every((line,i)=>value.rows[i]?.length===(line.parts?.length || 1))
        if (valid) previous=value
        if ((valid || value===null) && saved.until>Date.now()) { finish(previous); return }
        if (previous && active) set({identity,duration,sheet,layout:previous,custom:!!reference})
      } catch { /* Recompute if the cache cannot be read. */ }
      if (!reference && !recording && !sheet.timed && !sheet.lines.some(l=>l.section || l.parts?.some(p=>p.section))) {
        finish(null)
        return
      }
      worker = new Worker(new URL('./duet.worker.ts',import.meta.url),{type:'module'})
      worker.onerror = ()=>finish(previous)
      worker.onmessage = async ({data})=>{
        if (!active) return
        if (data.lookup && online && recording && !reference) {
          try {
            const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(5500)])
            const references = await vocalReferences(input.song,recording,data.lookup,signal)
            if (active) worker?.postMessage({references})
          } catch { if (active) worker?.postMessage({references:[],failed:true}) }
          return
        }
        if (typeof data.xml==='string' && community) {
          try { worker?.postMessage({ttml:ttmlReference(data.xml)}) }
          catch { worker?.postMessage({ttml:''}) }
          return
        }
        const result = data.failed && previous ? previous : data.result || null
        save(cache,result,data.failed ? 600000 : 7*day)
        finish(result)
      }
      worker.postMessage({input,community,online})
    }
    void run().catch(()=>finish(previous))
    return ()=>{ active = false; controller.abort(); worker?.terminate() }
  },[enabled,identity,song,duration,sheet,recording,text,online,community,fileKey,revision])
  const loaded = enabled && state?.identity===identity && state.duration===duration && state.sheet===sheet ? state : undefined
  const edit=enabled && manual?.sheet===sheet && manual.song===song ? manual : undefined
  const artists=useMemo(()=>song ? distinct([...artistNames(song,recording).values(),
    ...loaded?.layout?.order || [],...Object.values(edit?.edits || {}).flat()]) : [],[song,recording,loaded,edit])
  const layout=useMemo(()=>edit ? corrected(sheet,loaded?.layout || null,artists,edit.edits) : loaded?.layout,
    [sheet,loaded,artists,edit])
  const apply=useCallback((edits:Corrections)=>{
    if (!edit || current.current!==identity) return false
    try {
      if (Object.keys(edits).length) localStorage.setItem(edit.id,JSON.stringify(edits))
      else localStorage.removeItem(edit.id)
      setManual({...edit,edits})
      return true
    } catch { report('Не удалось сохранить правки партий. Проверьте свободное место.'); return false }
  },[edit,identity])
  return {layout, custom:loaded?.custom, pending:enabled && !loaded, artists, edit, apply,
    async importFile(file?: File) {
      if (!file) return
      try {
        if (!/\.(txt|lrc|ttml)$/i.test(file.name) || file.size>512000) throw Error()
        const raw = await file.text()
        const reference = /\.ttml$/i.test(file.name) ? ttmlReference(raw) : raw
        if (!reference.trim() || reference.includes('\0') || reference.length>256000) throw Error()
        if (current.current!==identity) { report('Песня сменилась. Выберите разметку ещё раз.'); return }
        localStorage.setItem(fileKey,reference)
        refresh(n=>n+1)
      } catch { report('Не удалось сохранить разметку. Выберите LRC, TXT или TTML в UTF-8.') }
    },
    remove() { localStorage.removeItem(fileKey); refresh(n=>n+1) },
  }
}
