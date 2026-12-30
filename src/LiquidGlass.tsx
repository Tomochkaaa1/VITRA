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
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const pixels = ctx.createImageData(width, height)
  const { data } = pixels
  // Same rounded bezel profile as Liquid Glass UI's engine.ts (MIT).
  // The R/G channels encode the inward normal times the pull at the rim.
  // Leave the flat centre neutral so it never distorts the entire scene.
  for (let y = 0; y < height; y++) {
    const dy = y + .5 - height / 2
    const ny = Math.max(0, Math.abs(dy) - height / 2 + radius)
    for (let x = 0; x < width; x++) {
      const dx = x + .5 - width / 2
      const nx = Math.max(0, Math.abs(dx) - width / 2 + radius)
      const d = Math.sqrt(nx * nx + ny * ny)
      const t = Math.min(1, d / radius)
      const pull = d ? 127 * (1 - Math.sqrt(1 - t * t)) / d : 0
      const i = (y * width + x) * 4
      data[i] = 127.5 - Math.sign(dx) * nx * pull
      data[i + 1] = 127.5 - Math.sign(dy) * ny * pull
      data[i + 3] = 255
    }
  }
  ctx.putImageData(pixels, 0, 0)
  const url = canvas.toDataURL()
  if (shapes.size >= 24) shapes.delete(shapes.keys().next().value!)
  shapes.set(key, url)
  return url
}

const Refraction = memo(function Refraction({ interactive }: { interactive: boolean }) {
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
