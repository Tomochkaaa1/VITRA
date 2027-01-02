import { useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { clamp, getGlassEngine, smooth, type GlassLens, type GlassView } from './components/liquid-glass/engine'
import { drawDom } from './components/liquid-glass/dom-snapshot'
import { android, invoke, prefersReducedMotion } from './playerPlatform'
import { liquidDefaults, liquidShape, type MorphOptions } from './morphGeometry'
import './liquid-morph.css'

type Anchor = HTMLElement | DOMRect
type Target = () => HTMLElement | null | undefined
const solid = matchMedia('(prefers-reduced-transparency:reduce),(prefers-contrast:more),(forced-colors:active)')

// Let existing layouts supply the resting box. Free popups can flip to the
// opposite side, and stay in the viewport on narrow or short windows.
function place(panel: HTMLElement, from: DOMRect) {
  panel.style.removeProperty('transform')
  const box = panel.getBoundingClientRect()
  const above = from.top, below = innerHeight - from.bottom
  let y = box.top
  if (box.bottom > innerHeight - 6 && above > below) y = from.top - box.height - 10
  if (box.top < 6 && below > above) y = from.bottom + 10
  const mx = clamp(box.left, 6, innerWidth - box.width - 6) - box.left
  const my = clamp(y, 6, innerHeight - box.height - 6) - box.top
  if (mx || my) panel.style.transform = 'translate(' + mx + 'px,' + my + 'px)'
}

function lensFor(panel: HTMLElement, layer: HTMLElement, from: DOMRect, to: DOMRect, options: typeof liquidDefaults) {
  const stage = panel.closest('.music-stage') ?? document.body
  const bright = !!stage.querySelector('.atmosphere.light')
  const {left, top} = layer.getBoundingClientRect()
  const x = Math.floor(Math.min(from.left, to.left)) - 32
  const y = Math.floor(Math.min(from.top, to.top)) - 32
  const width = Math.ceil(Math.max(from.right, to.right)) - x + 32
  const height = Math.ceil(Math.max(from.bottom, to.bottom)) - y + 34
  const region = {left:x, top:y, right:x + width, bottom:y + height}
  const engine = solid.matches ? null : getGlassEngine()
  const canvas = document.createElement('canvas')
  const ctx = engine && canvas.getContext('2d')
  let shape = liquidShape(from, to, 0, options)
  let painted = -Infinity
  const paint = (back: CanvasRenderingContext2D) => {
    const now = performance.now()
    if (now - painted < 85) return false
    painted = now
    const cover = stage.querySelector<HTMLImageElement>('.atmosphere img')
    if (cover?.naturalWidth && !stage.classList.contains('no-session')) {
      // Sample just the moving atmosphere beneath the lens. The sharp sleeve is
      // a separate foreground layer and must not inherit the atmosphere's blur.
      const rect = cover.getBoundingClientRect()
      const blur = innerWidth * .08, pad = blur * 2
      const left = Math.max(x-pad,rect.left), top = Math.max(y-pad,rect.top)
      const w = Math.min(x+width+pad,rect.right)-left, h = Math.min(y+height+pad,rect.bottom)-top
      const sx = cover.naturalWidth/rect.width, sy = cover.naturalHeight/rect.height
      back.save()
      back.filter = 'blur(' + Math.ceil(blur * back.getTransform().a) + 'px) saturate(1.38)'
      back.drawImage(cover, (left-rect.left)*sx, (top-rect.top)*sy, w*sx, h*sy, left-x, top-y, w, h)
      back.restore()
      const shade = stage.querySelector('.atmosphere-shade')
      if (shade) drawDom(back, shade, {origin:region,region})
      const sleeve = stage.querySelector('.sleeve')
      if (sleeve) drawDom(back, sleeve, {origin:region, region, skip:el => el.matches('button')})
    } else {
      drawDom(back, stage, {origin:region, region, skip:el => el === panel || el.hasAttribute('data-glass-skip')})
    }
  }
  const tone = getComputedStyle(panel).getPropertyValue('--morph-color').trim() || '#1b161d'
  const color = engine?.resolveColor(tone) ?? [0,0,0,1]
  function lens(): GlassLens {
    const {cx, cy, hx, hy, radius, blob} = shape
    return {
      left:x-left, top:y-top, width, height, unit:.42, cx:cx-x, cy:cy-y, hx, hy, radius, blob, bodyX:0,
      screenX:cx, screenY:cy, bevel:30, shadow:.48, shadowSoftness:40, shadowOffset:18, shadowFlush:true,
      strength:.46, color:[color[0],color[1],color[2]], surface:[.08,.06,.1], edgeClear:.18,
      border:[1,1,1], borderAlpha:.28, borderWidth:.9, cursorLight:true,
      tune:{inner:.75, rim:.72, saturation:1.22, caustic:.46},
      refraction:{paint, refract:0, magnify:0, dispersion:.18, blurCenter:0, blurEdge:0,
        bezel:{depth:Math.min(radius, 18), bend:24 * options.refraction, split:.075, shine:.36},
        blur:options.blurStrength * (bright ? 1.25 : 1), frost:bright ? .78 : .62},
    }
  }
  const bud = document.createElement('i'), face = document.createElement('i')
  const fallback = () => layer.replaceChildren(face, bud)
  const view: GlassView | null = engine && ctx ? {
    canvas, ctx, visible:true, dirty:true, step:() => false, lens, lost:fallback,
  } : null
  if (engine && view) {
    layer.append(canvas)
    engine.add(view)
  } else fallback()
  function box(el:HTMLElement, cx:number, cy:number, hx:number, hy:number, r:number) {
    Object.assign(el.style, {left:cx - hx - left + 'px', top:cy - hy - top + 'px',
      width:2*hx + 'px', height:2*hy + 'px', borderRadius:r + 'px'})
  }
  return {
    frame(t:number) {
      shape = liquidShape(from, to, t, options)
      if (view && canvas.parentNode) view.dirty = true
      else {
        const {cx,cy,hx,hy,radius,blob} = shape
        box(face,cx,cy,hx,hy,radius)
        bud.hidden = !blob
        if (blob) box(bud,cx+blob.x,cy+blob.y,blob.r+blob.k*.18,blob.r+blob.k*.18,blob.r)
      }
      const {cx,cy,hx,hy} = shape
      return Math.max(cx-hx-to.left, cy-hy-to.top, to.right-cx-hx, to.bottom-cy-hy)
    },
    run(step: () => boolean) {
      if (engine && view) return engine.drive(step)
      let frame = 0
      const next = () => { if (step()) frame = requestAnimationFrame(next) }
      frame = requestAnimationFrame(next)
      return () => cancelAnimationFrame(frame)
    },
    release() { if (view) engine?.remove(view) },
  }
}

type Morph = MorphOptions & {
  panel: Target
  anchor: () => Anchor | null | undefined
  floating?: boolean
  items?: string
}

// Presence belongs to the animation. Media, preferences and aria-expanded
// always follow the requested value, including while a panel is returning.
export function useLiquidMorph<T>(value: T, spec: Morph): T {
  const open = !!value
  const last = useRef(value)
  const [present, keep] = useState(open)
  const clock = useRef({t:0, content:0})
  const afterClose = useRef<(() => void) | null>(null)
  useLayoutEffect(() => {
    if (value || !present) last.current = value
    // Keep hidden foreground styles until React has committed the collapsed
    // shell (or unmounted the free popup). Avoid a last-frame full-size flash.
    if (!open && !present && afterClose.current) {
      afterClose.current()
      afterClose.current = null
    }
  })
  useLayoutEffect(() => {
    if (!open && !present) return
    const panel = spec.panel(), anchor = spec.anchor()
    const time = clock.current
    const finish = () => {
      time.t = time.content = Number(open)
      keep(open)
    }
    if (!panel || !anchor) { finish(); return }
    const source = anchor instanceof HTMLElement ? anchor : null
    const origin = () => anchor instanceof DOMRect ? anchor : anchor.getBoundingClientRect()
    const position = () => { if (spec.floating) place(panel, origin()) }
    position()
    if (spec.floating && open) window.addEventListener('resize', position)
    const cleanupPosition = () => window.removeEventListener('resize', position)
    if (!source?.contains(panel)) panel.inert = !open
    if (prefersReducedMotion() || !origin().width || !panel.offsetWidth) {
      finish()
      return cleanupPosition
    }
    if (open) keep(true)
    const style = getComputedStyle(panel)
    const options = {...liquidDefaults, cornerRadius:parseFloat(style.borderTopLeftRadius) || 24, ...spec}
    const layer = document.createElement('div')
    layer.className = 'liquid-morph'
    layer.setAttribute('aria-hidden', 'true')
    layer.setAttribute('data-glass-skip','')
    panel.dataset.morphing = 'liquid'
    const items = new Set<HTMLElement>()
    const collect = () => {
      const current = Array.from(panel.querySelectorAll<HTMLElement>(spec.items ?? ':scope > :not(.liquid-optics)'))
        .filter(item => !item.closest('.liquid-optics,.liquid-morph'))
      for (const item of current) if (!items.has(item)) {
        items.add(item)
        item.setAttribute('data-morph-content', '')
      }
      return current
    }
    collect()
    const icon = source?.querySelector<HTMLElement>('button[data-morph-trigger]') ?? source
    panel.append(layer)
    let renderer = lensFor(panel, layer, origin(), panel.getBoundingClientRect(), options)
    let previous = performance.now()
    let released = false
    const release = () => {
      if (released) return
      released = true
      renderer.release()
      layer.remove()
      delete panel.dataset.morphing
      icon?.style.removeProperty('--morph-icon')
      for (const item of items) {
        item.removeAttribute('data-morph-content')
        item.style.removeProperty('opacity')
        item.style.removeProperty('translate')
      }
    }
    const measure = () => {
      panel.dataset.morphing = 'liquid'
      layer.style.translate = ''
      renderer.release()
      layer.replaceChildren()
      renderer = lensFor(panel, layer, origin(), panel.getBoundingClientRect(), options)
    }
    let size = panel.getBoundingClientRect()
    const resize = () => {
      const next = panel.getBoundingClientRect()
      if (next.left !== size.left || next.top !== size.top || next.width !== size.width || next.height !== size.height) measure()
      size = next
    }
    const observer = new ResizeObserver(resize)
    observer.observe(panel)
    observer.observe(document.documentElement)
    const step = () => {
      // As in the shared spring driver, don't jump across the bridge if
      // WebView misses frames during a cold load or background suspension.
      const now = performance.now(), dt = clamp(now - previous, 0, 1000/30)
      previous = now
      if (prefersReducedMotion() || !panel.isConnected || (open ? time.t >= 1 : time.t <= 0)) {
        observer.disconnect()
        if (!open && present && panel.isConnected && !prefersReducedMotion())
          afterClose.current = release
        else release()
        finish()
        return false
      }
      time.t = clamp(time.t + dt / (open ? options.duration : -options.closingDuration))
      time.content = open
        ? Math.min(time.t, time.content + dt / (options.duration * .3))
        : Math.max(0, time.content - dt / (options.closingDuration * .55))
      const t = time.t
      icon?.style.setProperty('--morph-icon', String(1 - smooth(0, .18, t) + smooth(.55, .91, t)))
      // Hand the settled face to the compositor's live backdrop. Restoring
      // backdrop-filter also changes the fixed layer's containing block.
      const phase = t > .72 ? 'settling' : 'liquid'
      if (panel.dataset.morphing !== phase) {
        const before = layer.getBoundingClientRect()
        panel.dataset.morphing = phase
        layer.style.translate = ''
        const after = layer.getBoundingClientRect()
        layer.style.translate = (before.left-after.left) + 'px ' + (before.top-after.top) + 'px'
      }
      layer.style.opacity = String(1 - smooth(.72, .99, t))
      const gap = renderer.frame(t)
      const covered = t >= .48 ? 1 : 1 - smooth(4, 17, gap)
      // Full-sized controls must stay hidden until the resting live glass
      // takes over. The same geometry gate hides them before a close shrinks.
      const contentGate = smooth(.72, .9, t)
      collect().forEach((item, index) => {
        const start = .34 + Math.min(index, 7) * Math.min(.062, 36 / options.duration)
        const opacity = covered * contentGate * smooth(start, start + .2, time.content)
        item.style.opacity = String(opacity)
        item.style.translate = '0 ' + (1 - opacity) * 5 + 'px'
      })
      return true
    }
    const stop = step() ? renderer.run(step) : () => {}
    return () => {
      stop(); observer.disconnect()
      if (afterClose.current === release) afterClose.current = null
      release(); cleanupPosition()
    }
  }, [open])
  return open ? value : present ? last.current : value
}

export function MorphDialog({children, anchor}: {children:ReactNode; anchor: () => Anchor | null}) {
  return useLiquidMorph(children, {anchor, panel:() => document.querySelector<HTMLDialogElement>('.music-stage dialog[open]'),
    items:':scope > :is(form,div) > *, :scope > :not(form,div,.liquid-optics)'})
}

function feedback() {
  if (android) void invoke('morph_tick').catch(() => {})
  else navigator.vibrate?.(6)
}

// A short press stays a native click. Capture only bridges the hold/drag;
// hit-test the actual controls so scrolling, disabled items and labels agree.
export function useMorphPress(open: boolean, panel: Target, toggle: () => void, cancel: () => void,
  selectRange?: (level:number) => void) {
  const clean = useRef<() => void>(() => {})
  const suppress = useRef(false)
  useLayoutEffect(() => () => clean.current(), [])
  return {
    'data-morph-trigger':'',
    onContextMenu: (event:React.MouseEvent) => event.preventDefault(),
    onPointerDown(e:ReactPointerEvent<HTMLElement>) {
      if (!e.isPrimary || e.button !== 0) return
      suppress.current = false
      if (open) return
      const {pointerId:id, clientX:x, clientY:y, currentTarget:key} = e
      key.setPointerCapture(id)
      let held = false, hot:HTMLElement | null = null
      function hold() {
        if (held) return
        held = true
        suppress.current = true
        toggle()
        feedback()
      }
      const timer = window.setTimeout(hold, 165)
      function move(event:PointerEvent) {
        if (event.pointerId !== id) return
        if (Math.hypot(event.clientX - x, event.clientY - y) > 7) hold()
        if (!held) return
        const hit = document.elementFromPoint(event.clientX, event.clientY)
        const item = hit?.closest<HTMLElement>('button,label,[role=menuitem],[role=option],[role=switch],[data-glass-item]')
        const next = item && item !== key && panel()?.contains(item) &&
          !item.matches(':disabled,[aria-disabled=true],:has(:disabled)') ? item : null
        if (hot === next) return
        hot?.removeAttribute('data-morph-hot')
        hot = next
        if (hot) { hot.setAttribute('data-morph-hot',''); feedback() }
      }
      function end(event:PointerEvent) {
        if (event.pointerId !== id) return
        if (held && event.type === 'pointerup') move(event)
        clean.current()
        if (held) {
          if (hot instanceof HTMLInputElement && hot.type === 'range' && selectRange && event.type === 'pointerup') {
            const box = hot.getBoundingClientRect()
            selectRange(hot.getAttribute('aria-orientation') === 'vertical'
              ? (box.bottom - event.clientY) / box.height : (event.clientX - box.left) / box.width)
          } else if (hot && event.type === 'pointerup') hot.click()
          else cancel()
        }
      }
      function abort() { clean.current(); if (held) cancel() }
      clean.current = () => {
        clearTimeout(timer)
        hot?.removeAttribute('data-morph-hot')
        window.removeEventListener('pointermove', move, true)
        window.removeEventListener('pointerup', end, true)
        window.removeEventListener('pointercancel', end, true)
        window.removeEventListener('blur', abort)
      }
      window.addEventListener('pointermove', move, true)
      window.addEventListener('pointerup', end, true)
      window.addEventListener('pointercancel', end, true)
      window.addEventListener('blur', abort)
    },
    onClick(e:React.MouseEvent) {
      if (!suppress.current || e.detail === 0) toggle()
      suppress.current = false
    },
  }
}
