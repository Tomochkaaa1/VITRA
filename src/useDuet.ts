import {useEffect, useRef, useState} from 'react'
import type {DuetInput, Layout} from './duet'
import type {RecordingInfo, Sheet} from './lyrics'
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
async function cacheKey(value:string) {
  if (!crypto.subtle) return ''
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))
  return 'duet:1:'+Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
}
function save(key:string, result:Layout | null, ttl:number) {
  if (!key) return
  try {
    const value = JSON.stringify({result,until:Date.now()+ttl})
    if (value.length > 40000) return
    const recent: string[] = JSON.parse(read('duet-recent') || '[]')
    const keys = [key,...recent.filter(k=>k!==key)]
    for (const old of keys.slice(30)) if (old.startsWith('duet:1:')) localStorage.removeItem(old)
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
  const [state,set] = useState<{sheet:Sheet; identity:string; layout:Layout | null; custom:boolean}>()
  const enabled = visible && !!text && !fake && settings.duetMode!=='off'
  const community = !!settings.duetCommunity && !!settings.onlineLyrics && !!recording
  const duration = Math.round(media?.duration || 0)
  const current = useRef(identity)
  current.current = identity
  useEffect(()=>{
    if (!enabled || !media) { set(undefined); return }
    const reference = read(fileKey)
    const input:DuetInput = {sheet,recording,reference,
      song:{artist:media.artist,title:media.title,album:media.album,duration}}
    let active = true, worker: Worker | undefined
    function finish(layout:Layout | null) {
      worker?.terminate()
      if (active) set({identity,sheet,layout,custom:!!reference})
    }
    async function run() {
      const cache = await cacheKey(JSON.stringify([input.song,recording,text,reference,community])).catch(()=>'')
      if (!active) return
      try {
        const saved = JSON.parse(read(cache) || 'null')
        if (saved?.until>Date.now() && (saved.result===null || saved.result?.rows?.length===sheet.lines.length)) {
          finish(saved.result)
          return
        }
      } catch { /* Recompute if the cache cannot be read. */ }
      if (!reference && !recording && !sheet.lines.some(l=>l.section || l.parts?.some(p=>p.section))) {
        finish(null)
        return
      }
      worker = new Worker(new URL('./duet.worker.ts',import.meta.url),{type:'module'})
      worker.onerror = ()=>finish(null)
      worker.onmessage = ({data})=>{
        if (!active) return
        if (data.xml) {
          try {
            const reference = ttmlReference(data.xml)
            worker?.postMessage({input:{...input,reference,source:'AMLL'},community:false})
          } catch { finish(null) }
          return
        }
        const result = data.result || null
        save(cache,result,data.failed ? 600000 : 7*day)
        finish(result)
      }
      worker.postMessage({input,community})
    }
    void run().catch(()=>finish(null))
    return ()=>{ active = false; worker?.terminate() }
  },[enabled,identity,duration,sheet,recording,text,community,fileKey,revision])
  const loaded = enabled && state?.identity===identity && state.sheet===sheet ? state : undefined
  return {layout:loaded?.layout, custom:loaded?.custom, pending:enabled && !loaded,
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
