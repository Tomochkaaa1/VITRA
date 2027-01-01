import { createElement, memo, useContext, useId, useLayoutEffect, useRef, type ComponentPropsWithRef } from 'react'
import { StaticGlass } from './components/liquid-glass/glass-layer'
import { GlassButton, type GlassButtonProps } from './components/liquid-glass/glass-button'
import { GlassButtonGroup, type GlassButtonGroupProps } from './components/liquid-glass/glass-button-group'

// The player deliberately excludes its cover, controls and scrolling text from
// the toolbar's WebGL snapshot. For a popup over those layers, bend the actual
// composited backdrop in WebView2 instead. Only the lens shape is cached.
const shapes = new Map<string, string>()

function bevelMap(width: number, height: number, radius: number) {
  const key = [width, height, radius].join('/')
  const cached = shapes.get(key)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  // This small map is serialized once. Avoid a synchronous GPU readback
  // while the first morph is drawing into the shared WebGL context.
  const ctx = canvas.getContext('2d', {willReadFrequently:true})
  if (!ctx) return
  // Paint four edge profiles and quarter-domes with vector gradients. R/G
  // encode the inward normal, neutral grey leaves the centre undistorted.
  const neutral = 'rgb(128 128 0)'
  ctx.fillStyle = neutral
  ctx.fillRect(0,0,width,height)
  for (let side=0; side<4; side++) {
    const angle = side * Math.PI / 2
    const w = side % 2 ? height : width, h = side % 2 ? width : height
    const r = Math.min(radius, w/2, h/2)
    ctx.save()
    ctx.translate(width/2,height/2)
    ctx.rotate(angle)
    ctx.translate(-w/2,-h/2)
    const edge = ctx.createLinearGradient(0,r,0,0)
    const dome = ctx.createRadialGradient(r,r,0,r,r,r)
    const normals = ctx.createConicGradient(0,r,r)
    for (let i=0; i<=32; i++) {
      const t = i/32, pull = 1 - Math.sqrt(1-t*t)
      const normal = (a:number, n:number) => 'rgb(' + (128-127*Math.cos(a)*n) + ' ' + (128-127*Math.sin(a)*n) + ' 0)'
      edge.addColorStop(t,normal(angle-Math.PI/2,pull))
      dome.addColorStop(t,'rgb(128 128 0 / ' + (1-pull) + ')')
      normals.addColorStop(t,normal(angle+t*2*Math.PI,1))
    }
    ctx.fillStyle = edge
    ctx.fillRect(r,0,w-2*r,r)
    ctx.fillStyle = normals
    ctx.fillRect(0,0,r,r)
    ctx.fillStyle = dome
    ctx.fillRect(0,0,r,r)
    ctx.restore()
  }
  const url = canvas.toDataURL()
  if (shapes.size >= 24) shapes.delete(shapes.keys().next().value!)
  shapes.set(key, url)
  return url
}

export const Refraction = memo(function Refraction({ interactive }: { interactive: boolean }) {
  const staticGlass = useContext(StaticGlass)
  const id = 'liquid-' + useId()
  const optics = useRef<HTMLElement>(null)
  const reflection = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const node = optics.current!
    const host = node.parentElement!
    if (staticGlass) return
    const image = node.querySelector('feImage')!
    const bend = node.querySelector('feDisplacementMap')!
    const solid = matchMedia('(prefers-reduced-transparency:reduce), (prefers-contrast:more), (forced-colors:active)')
    const still = matchMedia('(prefers-reduced-motion:reduce)')
    const resize = new ResizeObserver(([entry]) => {
      const { inlineSize: w, blockSize: h } = entry.borderBoxSize[0]
      if (!w || !h) return
      const radius = Math.min(w / 2, h / 2, parseFloat(getComputedStyle(host).borderTopLeftRadius) || 0)
      if (!radius) return
      // The field varies smoothly and doesn't depend on display DPI.
      const ratio = Math.min(1, 320 / Math.max(w, h))
      const url = bevelMap(Math.round(w * ratio), Math.round(h * ratio), Math.max(1, Math.round(radius * ratio)))
      if (!url) return
      // Percentage lengths here resolve against the zero-size SVG in
      // Chromium. Give feImage the host's *CSS* dimensions, including at 125% DPI.
      image.setAttribute('width', String(w))
      image.setAttribute('height', String(h))
      image.setAttribute('href', url)
      bend.setAttribute('scale', String(2.15 * radius))
      host.style.setProperty('--liquid-bend', 'url(#' + id + ')')
    })
    function observe() {
      if (solid.matches) {
        resize.disconnect()
        host.style.removeProperty('--liquid-bend')
      } else resize.observe(host, { box: 'border-box' })
    }
    observe()
    solid.addEventListener('change', observe)
    // Keep movement on its own layer. An inherited custom property here
    // would also invalidate the SVG filter on every pointer movement.
    let frame = 0, x = 0, y = 0
    function move(event: PointerEvent) {
      if (still.matches || solid.matches || event.pointerType === 'touch') return
      x = event.clientX
      y = event.clientY
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const rect = host.getBoundingClientRect()
        reflection.current!.style.transform = `translate3d(${Math.round(x - rect.left)}px,${Math.round(y - rect.top)}px,0)`
      })
    }
    if (interactive) host.addEventListener('pointermove', move, { passive:true })
    return () => {
      host.style.removeProperty('--liquid-bend')
      resize.disconnect()
      solid.removeEventListener('change', observe)
      cancelAnimationFrame(frame)
      host.removeEventListener('pointermove', move)
    }
  }, [id, interactive, staticGlass])

  if (staticGlass) return <i ref={optics} className="liquid-optics" aria-hidden="true"/>
  return <i ref={optics} className="liquid-optics" aria-hidden="true">
    <svg focusable="false" width="0" height="0"><defs>
      <filter id={id} x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feImage x="0" y="0" preserveAspectRatio="none" result="bezel"/>
        <feDisplacementMap in="SourceGraphic" in2="bezel" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </defs></svg>
    {interactive && <i ref={reflection} className="liquid-reflection"/>}
  </i>
})

type Surface = 'panel' | 'popup' | 'action' | 'lens' | 'notice' | 'control' | 'option'
type Tag = 'dialog' | 'button' | 'div' | 'output' | 'small' | 'p' | 'i'
type Props = { [K in Tag]: { as: K; surface: Surface } & ComponentPropsWithRef<K> }[Tag]
  | ({ as: 'trigger' } & GlassButtonProps)
  | ({ as: 'toolbar' } & GlassButtonGroupProps)

// Preserve the original native element, ref, tab order and box metrics.
// Items inside a panel share its refraction, including long result lists.
export function LiquidGlass(props: Props) {
  if (props.as === 'trigger') {
    const { as, ...button } = props
    return <GlassButton data-liquid={as} {...button}/>
  }
  if (props.as === 'toolbar') {
    const { as, ...group } = props
    return <GlassButtonGroup data-liquid={as} {...group}/>
  }
  const { as, surface, children, ...rest } = props
  const shared = surface === 'control' || surface === 'option'
  return createElement(as, { ...rest, 'data-liquid': surface, 'data-glass-skip': '' },
    !shared && <Refraction interactive={as === 'dialog' || as === 'button' || as === 'div'}/>, children)
}
