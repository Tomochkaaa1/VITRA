import { useId, useMemo, type CSSProperties, type ReactNode } from 'react'
import type { Widget } from './model'

// A fixed 72-unit stem pair. The straight sections grow, the shoulders keep
// their original radii. All contours are filled with the even-odd rule.
function loop(x: number, y: number, w: number, h: number, r: number) {
  const b = y + h,
    cx = x + w / 2,
    right = x + w
  const side = w * 0.28,
    cap = r * 0.55
  return `M${cx} ${y}
    C${cx + side} ${y} ${right} ${y + r - cap} ${right} ${y + r}
    V${b - r} C${right} ${b - r + cap} ${cx + side} ${b} ${cx} ${b}
    C${cx - side} ${b} ${x} ${b - r + cap} ${x} ${b - r}
    V${y + r} C${x} ${y + r - cap} ${cx - side} ${y} ${cx} ${y} Z`
}
function outline(c: string, h: number) {
  const m = h * 0.5,
    k = h * 0.745
  switch (c) {
    case '0':
      return loop(0, 0, 72, h, 37) + loop(22, 19, 28, h - 38, 16)
    case '1':
      return `M9 34 L38 4 Q40 2 44 2 H56 Q59 2 59 5 V${h - 5} q0 3 -3 3 H40 q-3 0 -3 -3 V34 L12 57 Q8 60 8 55 V38 Q8 35 9 34 Z`
    case '2':
      return `M1 38 Q1 0 36 0 Q72 0 72 38 V${m - 40}
      C72 ${m + 4} 22 ${m + 22} 22 ${m + 67} V${h - 21} H69 q3 0 3 3 v13 q0 3 -3 3 H3 q-3 0 -3 -3 V${m + 65}
      C0 ${m + 14} 50 ${m - 4} 50 ${m - 43} V36 Q50 19 36 19 Q22 19 22 36 V${h * 0.32} h-21 Z`
    case '3':
      return `M1 38 Q1 0 36 0 Q72 0 72 38 V${m - 30} Q72 ${m - 8} 56 ${m} Q72 ${m + 8} 72 ${m + 30}
      V${h - 38} q0 38 -36 38 q-36 0 -36 -38 V${h * 0.69} h22 V${h - 36} q0 17 14 17 q14 0 14 -17
      V${m + 30} q0 -20 -17 -20 H23 v-20 H33 q17 0 17 -20 V36 Q50 19 36 19 Q22 19 22 36 V${h * 0.31} H1 Z`
    case '4':
      return `M29 5 Q29 2 32 2 H62 Q65 2 65 5 V${k} H72 q3 0 3 3 v13 q0 3 -3 3 H65 V${h - 5}
      q0 3 -3 3 H47 q-3 0 -3 -3 V${k + 19} H3 q-3 0 -3 -3 V${k + 2} Z M43.7 34 L18 ${k} H44 V34 Z`
    case '5':
      return `M5 2 H68 q3 0 3 3 V21 H23 L22 ${m - 30} Q29 ${m - 42} 44 ${m - 42}
      Q72 ${m - 42} 72 ${m - 6} V${h - 38} q0 38 -36 38 q-36 0 -36 -38 V${h * 0.69}
      H22 V${h - 36} q0 17 14 17 q14 0 14 -17 V${m - 3} q0 -19 -14 -19 q-14 0 -14 19 H1 L2 5 Q2 2 5 2 Z`
    case '6':
    case '9':
      return (
        `M72 38 Q72 0 36 0 Q0 0 0 38 V${h - 37} q0 37 36 37 q36 0 36 -37 V${m}
      Q72 ${m - 37} 44 ${m - 37} Q29 ${m - 37} 22 ${m - 25} V36 Q22 19 36 19 Q50 19 50 36 V${h * 0.3} H72 Z` +
        loop(22, m - 17, 28, h - m - 2, 16)
      )
    case '7':
      return `M3 2 H69 q3 0 3 3 V20 L32 ${h - 2} H10 L50 21 H0 V5 Q0 2 3 2Z`
    case '8':
      return (
        `M0 37 Q0 0 36 0 Q72 0 72 37 V${m - 29} Q72 ${m - 8} 57 ${m} Q72 ${m + 8} 72 ${m + 29}
      V${h - 37} q0 37 -36 37 q-36 0 -36 -37 V${m + 29} Q0 ${m + 8} 15 ${m} Q0 ${m - 8} 0 ${m - 29} Z` +
        loop(22, 19, 28, m - 29, 16) +
        loop(22, m + 10, 28, h - m - 29, 16)
      )
    default:
      return ''
  }
}

const offsets = [10, 94, 187, 211, 298, 390, 414, 501]

// The gradient of a softened glyph mask points into each stroke, including
// the counters of 0, 6, 8 and 9. Only the wallpaper is displaced.
function prismMap(time: string, width: number, h: number) {
  const canvas = document.createElement('canvas')
  const scale = Math.min(.6, 480 / (h + 6))
  const w = canvas.width = Math.round(width * scale)
  const height = canvas.height = Math.round((h + 6) * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const mask = new Path2D()
  for (const [i,c] of [...time].entries()) {
    const x = offsets[i]
    if (c === ':') {
      for (const n of [.29,.71]) {
        mask.moveTo(x + 12.4, 3 + h*n)
        mask.arc(x,3 + h*n,12.4,0,Math.PI*2)
      }
    } else {
      const transform = new DOMMatrix().translate(x,3)
      if (c === '9') transform.translateSelf(72,h).rotateSelf(180)
      mask.addPath(new Path2D(outline(c,h)), transform)
    }
  }
  ctx.scale(w/width, height/(h+6))
  ctx.filter = 'blur(2px)'
  ctx.fill(mask,'evenodd')
  const pixels = ctx.getImageData(0,0,w,height)
  const data = pixels.data
  const alpha = (i: number) => data[i+3] || 0
  for (let i=0; i<data.length; i+=4) {
    data[i] = 128 + alpha(i+4) - alpha(i-4)
    data[i+1] = 128 + alpha(i+w*4) - alpha(i-w*4)
  }
  for (let i=3; i<data.length; i+=4) data[i] = 255
  ctx.putImageData(pixels,0,0)
  return canvas.toDataURL()
}

export function Prism({
  time,
  p,
  mini,
  background,
}: {
  time: string
  p: Widget
  mini: boolean
  background?: ReactNode
}) {
  const id = 'prism' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const width = time.length === 5 ? 380 : 583
  const h = mini ? 376 : Math.max(190, (width * p.h) / p.w - 6)
  const height = h + 6
  const symbols = [...time].flatMap((c, i) => {
    const x = offsets[i]
    if (c === ':') return [0.29, 0.71].map((n) => <circle key={i + '-' + n} cx={x} cy={3 + h * n} r={12.4} />)
    return (
      <path
        key={i}
        d={outline(c, h)}
        transform={`translate(${x} 3)` + (c === '9' ? ` rotate(180 36 ${h / 2})` : '')}
        fillRule="evenodd"
        clipRule="evenodd"
      />
    )
  })
  const blur = mini ? 1 : p.prismBlur
  const opacity = mini ? 0.52 : 1 - p.prismTransparency / 100
  const rim = mini ? 0.8 : p.prismRim / 100
  const refract = !!background && rim > 0
  const map = useMemo(() => refract ? prismMap(time,width,h) : undefined, [refract,time,width,h])
  return (
    <div className="prism-time" style={{ '--prism-blur': blur + 'px' } as CSSProperties}>
      <svg className="prism-defs" width="0" height="0" aria-hidden="true">
        <defs>
          {map && <filter id={id+'bend'} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
            <feImage href={map} width={p.w} height={p.h} preserveAspectRatio="none" result="normals"/>
            <feDisplacementMap in="SourceGraphic" in2="normals" scale={Math.min(48, 34*p.w/width)*rim}
              xChannelSelector="R" yChannelSelector="G"/>
          </filter>}
          <clipPath id={id} clipPathUnits="objectBoundingBox" transform={`scale(${1 / width} ${1 / height})`}>
            {symbols}
          </clipPath>
        </defs>
      </svg>
      <div className="prism-frost" style={{ clipPath: 'url(#' + id + ')' }}>
        {map ? <div className="prism-lens" style={{filter:'url(#'+id+'bend)'}}>{background}</div> : background}
      </div>
      <svg role="img" aria-label={time} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
        <defs>
          <linearGradient id={id + 'body'} x1="0%" y1="0%" x2="18%" y2="100%">
            <stop stopColor="currentColor" />
            <stop offset=".5" stopColor="currentColor" stopOpacity=".84" />
            <stop offset="1" stopColor="currentColor" stopOpacity=".98" />
          </linearGradient>
          <linearGradient id={id + 'rim'} x1="0%" y1="0%" x2="85%" y2="100%">
            <stop stopColor="white" />
            <stop offset=".15" stopColor="white" stopOpacity=".12" />
            <stop offset=".48" stopColor="white" stopOpacity=".34" />
            <stop offset=".68" stopColor="white" stopOpacity=".04" />
            <stop offset="1" stopColor="white" stopOpacity=".88" />
          </linearGradient>
        </defs>
        <g
          fill={'url(#' + id + 'body)'}
          fillOpacity={opacity}
          stroke={'url(#' + id + 'rim)'}
          strokeWidth={mini ? 2 : 1.05}
          strokeOpacity={rim}
          strokeLinejoin="round"
        >
          {symbols}
        </g>
      </svg>
    </div>
  )
}
