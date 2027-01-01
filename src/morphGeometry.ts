import { clamp, lerp, smooth } from './components/liquid-glass/engine.ts'

export const liquidDefaults = {
  neck: 1, bounce: .3, stiffness: 225, damping: 12,
  duration: 750, closingDuration: 540, cornerRadius: 24, refraction: 1, blurStrength: 12,
}
export type MorphOptions = Partial<typeof liquidDefaults>
type Box = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>

// Evaluate the same path in either direction. A reversal only changes the clock.
export function liquidShape(from: Box, to: Box, t: number, o = liquidDefaults) {
  const r = Math.min(from.width, from.height) / 2
  const x = from.left + from.width / 2, y = from.top + from.height / 2
  const dx = to.left + to.width / 2 - x, dy = to.top + to.height / 2 - y
  const settle = Math.max(0, t - .48)
  const spring = Math.sin(Math.sqrt(o.stiffness) * settle) * Math.exp(-o.damping * settle / 2)
  const growth = 1 - (1 - smooth(0, .55, t)) ** 2 + o.bounce * .105 * spring * (1 - smooth(.8, 1, t))
  const hx = lerp(r, to.width / 2, growth), hy = lerp(r, to.height / 2, growth)
  const radius = Math.min(hx, hy, lerp(Math.min(hx, hy), o.cornerRadius, smooth(.12, .48, t)))
  // The bud leads the wide face. On a distant target (phone playlist) both travel together.
  const lead = Math.sin(Math.PI * smooth(0, .46, t)) * r * .8
  const cx = x + dx * growth + clamp(dx / r, -1, 1) * lead
  const cy = y + dy * growth + clamp(dy / r, -1, 1) * lead
  const drop = r * (1 - smooth(.04, .56, t))
  const k = .001 + r * o.neck * 1.65 * smooth(0, .17, t) * (1 - smooth(.34, .56, t))
  // Project the shrinking button onto the rounded box's nearest arc. The gap
  // must be < k/2 for the shader's smooth union to stay connected.
  const ax = clamp(x - cx, radius - hx, hx - radius)
  const ay = clamp(y - cy, radius - hy, hy - radius)
  const vx = x - cx - ax, vy = y - cy - ay
  const reach = radius + lerp(drop + .13 * k, -radius, smooth(.25, .56, t))
  const pull = Math.min(1, reach / Math.max(.001, Math.hypot(vx, vy)))
  const blob = drop > .01 ? {x:ax + vx * pull, y:ay + vy * pull, hx:drop, hy:drop, r:drop, k} : undefined
  return {cx, cy, hx, hy, radius, blob}
}
