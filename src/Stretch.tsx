import { useId, type CSSProperties } from 'react'

// Equal stem widths and rounded ends, with a tighter advance for "1".
const paths: Record<string, string> = {
  '0': 'M14 53 Q14 14 50 14 T86 53 V147 Q86 186 50 186 T14 147Z',
  '1': 'M13 44 L43 14 V186',
  '2': 'M14 54 Q14 14 50 14 Q86 14 86 54 C86 107 14 119 14 186 H86',
  '3': 'M14 50 Q14 14 49 14 Q84 14 84 54 Q84 98 47 98 Q86 98 86 144 Q86 186 50 186 Q14 186 14 149',
  '4': 'M75 186 V14 H61 L13 130 H93',
  '5': 'M84 14 H20 L16 93 Q25 78 49 78 Q86 78 86 118 V147 Q86 186 50 186 Q14 186 14 150',
  '6': 'M84 46 Q82 14 50 14 Q14 14 14 58 V148 Q14 186 50 186 Q86 186 86 148 V124 Q86 86 50 86 Q14 86 14 124',
  '7': 'M13 14 H87 C87 44 31 102 31 186',
  '8': 'M50 97 Q16 97 16 56 Q16 14 50 14 T84 56 Q84 97 50 97Z M50 97 Q14 97 14 142 Q14 186 50 186 T86 142 Q86 97 50 97Z',
  '9': 'M16 154 Q18 186 50 186 Q86 186 86 142 V52 Q86 14 50 14 Q14 14 14 52 V76 Q14 114 50 114 Q86 114 86 76',
}

export function Stretch({ time, period, height }: { time: string; period: string; height: number }) {
  const gradient = useId()
  let x = 0
  const glyphs = [...time].map((c, i) => {
    const offset = x
    x += (c === ':' ? 34 : c === '1' ? 58 : c === '4' ? 107 : 100) + 10
    return c === ':' ? (
      <g key={i} stroke="none" fill={'url(#' + gradient + ')'}>
        <circle cx={offset + 17} cy={63} r={15} />
        <circle cx={offset + 17} cy={137} r={15} />
      </g>
    ) : (
      <path key={i} transform={'translate(' + offset + ' 0)'} d={paths[c]} />
    )
  })
  return (
    <div className="stretch-time" style={{ '--stretch': height + '%' } as CSSProperties}>
      <svg
        role="img"
        aria-label={(time + ' ' + period).trim()}
        viewBox={'0 0 ' + (x - 10) + ' 200'}
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={gradient} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="200">
            <stop stopColor="currentColor" />
            <stop offset=".7" stopColor="currentColor" stopOpacity=".78" />
            <stop offset="1" stopColor="currentColor" stopOpacity=".96" />
          </linearGradient>
        </defs>
        <g
          stroke={'url(#' + gradient + ')'}
          strokeWidth={25}
          strokeLinejoin="round"
          strokeLinecap="round"
          fill="none"
        >
          {glyphs}
        </g>
      </svg>
      {period && <small>{period}</small>}
    </div>
  )
}
