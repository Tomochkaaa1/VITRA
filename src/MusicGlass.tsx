import { useMemo, useState, type CSSProperties } from 'react'
import { GlassCard } from './components/liquid-glass/glass-card'
import { LiquidGlass } from './LiquidGlass'
import type { Box, Display, Widget } from './model'

export type MusicBackdrop = { url: string; display: Display; rect: Box; moving: boolean }

// The webview can't sample through the Windows desktop. Put the matching
// part of the local wallpaper behind the lens, without copying desktop icons.
// In the gallery the card can read the scenery directly.
export function MusicGlass({prefs, backdrop, fallback}: {
  prefs: Widget; backdrop?: MusicBackdrop; fallback: string
}) {
  const [failed, fail] = useState('')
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
    bendMode:'bezel' as const, bendDepth:.44, refraction:2.55 * strength,
    dispersion:.55 * strength, rimShine:.8 * strength, light:.82 * strength,
    bevel:.72, inner:1.75, reflection:.64, caustic:1.35, fresnel:1.6,
    saturation:1 + .25 * strength, frostEdge:1 - .68 * strength,
    clearBlur:0, clearBlurEdge:1.2 * strength, borderAlpha:0, outlineAlpha:0,
    tintColor:'#151b27', dark:{tintColor:'#151b27'}, mirror:0,
  }),[strength])

  return <>
    <div className="mini-backdrop" aria-hidden="true" data-clear={blur === 0}
      style={{'--mini-tint':tint} as CSSProperties}>
      {src && <img className="mini-source" draggable={false} src={src} alt=""
        style={wall ? {width,height,left:-x,top:-y} : undefined}
        onLoad={()=>ready(src)} onError={()=>{if(wall) fail(wall.url)}}/>}
      <GlassCard key={moving ? 'moving' : JSON.stringify([loaded,x,y,width,height])}
        className="mini-glass rounded-[inherit]" material="clear" live={moving}
        tint={tint} blur={blur} optics={optics}/>
      {strength > 0 && <LiquidGlass as="i" surface="lens" className="mini-bevel"/>}
    </div>
    <div className="mini-rim" aria-hidden="true" data-glass-skip=""/>
  </>
}
