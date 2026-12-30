import { invoke as tauri } from '@tauri-apps/api/core'

declare global {
  interface Window {
    VitraAndroid?: { post(id: number, command: string, args: string): void }
    vitraReply?: (id: number, ok: boolean, value: unknown) => void
  }
}

export const android = location.origin === 'https://appassets.androidplatform.net' && !!window.VitraAndroid
export const prefersReducedMotion = () => document.documentElement.hasAttribute('data-reduced-motion') ||
  matchMedia('(prefers-reduced-motion: reduce)').matches
const pending = new Map<number, (ok: boolean, value: unknown) => void>()
let serial = 0

if (android) window.vitraReply = (id,ok,value) => pending.get(id)?.(ok,value)

// No synchronous media/network operations across the WebView boundary.
export function invoke<T = unknown>(command: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!android) return tauri<T>(command,args)
  return new Promise<T>((resolve,reject) => {
    const id = ++serial
    const timer = window.setTimeout(() => pending.get(id)?.(false,'Android не ответил'), 12000)
    pending.set(id,(ok,value) => {
      pending.delete(id)
      clearTimeout(timer)
      if (!ok) { reject(new Error(String(value))); return }
      try {
        if (command === 'media_art') {
          const binary = atob(String(value))
          const bytes = new Uint8Array(binary.length)
          for (let i=0; i<binary.length; i++) bytes[i] = binary.charCodeAt(i)
          value = bytes.buffer
        }
        resolve(value as T)
      } catch (error) { reject(error) }
    })
    try { window.VitraAndroid!.post(id,command,JSON.stringify(args)) }
    catch (error) { pending.get(id)?.(false,error) }
  })
}
