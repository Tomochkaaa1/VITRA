import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { GlassCard } from './components/liquid-glass/glass-card'
import type { Box, Display, Widget } from './model'

export type MusicBackdrop = { url: string; display: Display; rect: Box; moving: boolean }

// The webview can't sample through the Windows desktop. Put the matching
// part of the local wallpaper behind the lens, without copying desktop icons.
// In the gallery the card can read the scenery directly.
export function MusicGlass({prefs, backdrop, fallback}: {
  prefs: Widget; backdrop?: MusicBackdrop; fallback: string
}) {
  const img = useRef<HTMLImageElement>(null)
  const [failed, fail] = useState('')
  const [light, setLight] = useState(false)
  const [loaded, ready] = useState('')
  const wall = backdrop?.url && backdrop.url !== failed ? backdrop : undefined
  const src = backdrop ? wall?.url || fallback : ''
  const x = wall?.rect.x ?? 0
  const y = wall?.rect.y ?? 0
  const width = wall ? wall.display.width / wall.display.scale : 0
  const height = wall ? wall.display.height / wall.display.scale : 0
  const strength = prefs.glass / 100
  const tint = (1 - prefs.transparency / 100) * .68
  const blur = prefs.blur
  const moving = !!backdrop?.moving
  const optics = useMemo(() => ({
    bendMode:'bezel' as const, bendDepth:.38, refraction:1.75 * strength,
    dispersion:.34 * strength, rimShine:.75 * strength, light:.42 * strength,
    saturation:1 + .25 * strength, frostEdge:1 - .68 * strength,
    clearBlur:0, clearBlurEdge:1.2 * strength, borderAlpha:0, outlineAlpha:0,
    tintColor:'#151b27', dark:{tintColor:'#151b27'}, mirror:0,
  }),[strength])

  // Sample only the area under the labels, after the crop and tint. The
  // WebGL host's own tone describes its tint, not the underlying wallpaper.
  useLayoutEffect(() => {
    const image = img.current
    if (!image || loaded !== src || !image.naturalWidth || moving) return
    const w = image.parentElement!.clientWidth, h = image.parentElement!.clientHeight
    if (!w || !h) return
    const size = Math.max((width || w)/image.naturalWidth, (height || h)/image.naturalHeight)
    const sx = (image.naturalWidth - (width || w)/size)/2 + x/size
    const sy = (image.naturalHeight - (height || h)/size)/2 + y/size
    const ctx = document.createElement('canvas').getContext('2d')
    if (!ctx) return
    ctx.imageSmoothingQuality = 'high'
    const start = w/h < 1.27 ? 0 : .4
    ctx.drawImage(image,sx+w*start/size,sy,w*(1-start)/size,h/size,0,0,12,8)
    const pixels = ctx.getImageData(0,0,12,8).data
    let sum = 0
    for (let i=0; i<pixels.length; i+=4) sum += pixels[i]*.213 + pixels[i+1]*.715 + pixels[i+2]*.072
    setLight(sum/96*(1-tint) + 27*tint > 119)
  },[src,loaded,moving,width,height,x,y,backdrop?.rect.w,backdrop?.rect.h,tint])

  return <>
    <div className="mini-backdrop" aria-hidden="true" data-light={light} data-clear={blur === 0}
      style={{'--mini-tint':tint} as CSSProperties}>
      {src && <img className="mini-source" ref={img} draggable={false} src={src} alt=""
        style={wall ? {width,height,left:-x,top:-y} : undefined}
        onLoad={()=>ready(src)} onError={()=>{if(wall) fail(wall.url)}}/>}
      <GlassCard key={moving ? 'moving' : JSON.stringify([loaded,x,y,width,height])}
        className="mini-glass rounded-[inherit]" material="clear" live={moving}
        tint={tint} blur={blur} optics={optics}/>
    </div>
    <div className="mini-rim" aria-hidden="true" data-glass-skip=""/>
  </>
}
