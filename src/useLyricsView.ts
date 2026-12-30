import { useLayoutEffect, useRef, useState } from 'react'
import { followGlass } from './components/liquid-glass/glass-layer'
import { prefersReducedMotion } from './playerPlatform'

const cx = (r: DOMRect) => r.left + r.width / 2
const cy = (r: DOMRect) => r.top + r.height / 2
const move = {duration:680, easing:'cubic-bezier(.33,.04,.16,1)'}
const translate = (x: number, y: number) => x + 'px ' + y + 'px'

// Find the rows around the viewport without measuring thousands of off-screen lyrics.
function nearby(box: HTMLElement) {
  const rows = box.children as HTMLCollectionOf<HTMLElement>
  const from = box.scrollTop - box.clientHeight * .3
  const to = box.scrollTop + box.clientHeight * 1.3
  let lo = 0, hi = rows.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (rows[mid].offsetTop + rows[mid].offsetHeight < from) lo = mid + 1
    else hi = mid
  }
  const result: HTMLElement[] = []
  for (let i = lo; i < rows.length && rows[i].offsetTop < to; i++) result.push(rows[i])
  return result
}

function capture(stage: HTMLElement, animate: boolean) {
  const box = stage.querySelector<HTMLElement>('.verse')
  const parts = stage.querySelectorAll<HTMLElement>('.sleeve,.record-label,.playback-glass,.position,.playback .transport,.volume-control,.song-text')
  const rects = new Map<HTMLElement,DOMRect>()
  if (animate) parts.forEach(el => rects.set(el,el.getBoundingClientRect()))
  let anchor: HTMLElement | undefined
  let fraction = 0
  if (box && (animate || !box.classList.contains('tracking'))) {
    const rows = nearby(box)
    if (!box.classList.contains('tracking')) {
      const middle = box.scrollTop + box.clientHeight / 2
      anchor = rows.find(row => row.offsetTop + row.offsetHeight >= middle)
      if (anchor) fraction = (middle - anchor.offsetTop) / anchor.offsetHeight
    }
    if (animate) for (const row of rows) {
      const content = row.firstElementChild as HTMLElement
      rects.set(content,content.getBoundingClientRect())
    }
  }
  const seek = stage.querySelector('.position')
  return { rects, box, anchor, fraction, seekOpacity:animate && seek ? getComputedStyle(seek).opacity : '1' }
}

// Move the existing DOM nodes between layouts. The live seek slider, scroll position
// and word highlighting never need a second player or a screenshot of the old view.
export function useLyricsView(available: boolean, reducedMotion: boolean) {
  const stage = useRef<HTMLDivElement>(null)
  const [full, setFull] = useState(false)
  const before = useRef<ReturnType<typeof capture> | null>(null)
  const motions = useRef<Animation[]>([])
  function toggle() {
    if (!stage.current || !available) return
    before.current = capture(stage.current, !prefersReducedMotion())
    setFull(!full)
  }
  useLayoutEffect(() => {
    const root = stage.current!
    const start = before.current
    before.current = null
    motions.current.forEach(animation => animation.cancel())
    motions.current = []
    if (!available && full) { setFull(false); return }
    if (!start) return
    const {box, anchor, fraction, rects} = start
    if (box && anchor?.isConnected) {
      box.scrollTop = anchor.offsetTop + anchor.offsetHeight * fraction - box.clientHeight / 2
    }
    followGlass(root)
    if (prefersReducedMotion()) return

    // Measure both layouts before starting the first animation. If the user reverses
    // mid-flight, the previous capture already contains the in-flight positions.
    const end = new Map<HTMLElement,DOMRect>()
    rects.forEach((_, el) => { if (el.isConnected) end.set(el,el.getBoundingClientRect()) })
    const verse = root.querySelector<HTMLElement>('.song-text')
    const oldVerse = verse && rects.get(verse), nextVerse = verse && end.get(verse)
    const verseX = oldVerse && nextVerse ? cx(oldVerse) - cx(nextVerse) : 0
    const verseY = oldVerse && nextVerse ? cy(oldVerse) - cy(nextVerse) : 0
    const label = root.querySelector<HTMLElement>('.record-label')
    const leftAligned = label && getComputedStyle(label).textAlign !== 'center'
    if (box && oldVerse && nextVerse) {
      // Pull the lower fade above the glass while it passes underneath the lyrics.
      const edge = (height: number, position = '50%') => ({
        maskSize:'100% ' + height + 'px', maskPosition:'50% ' + position,
      })
      motions.current.push(box.animate([
        edge(oldVerse.height),
        edge(.84 * Math.min(oldVerse.height,nextVerse.height),'25%'),
        edge(nextVerse.height),
      ], move))
    }
    for (const [el, now] of end) {
      const old = rects.get(el)!
      if (!old.width || !old.height || !now.width || !now.height) continue
      const x = cx(old) - cx(now), y = cy(old) - cy(now)
      const ratio = old.height / now.height
      let frames: Keyframe[]
      if (el.classList.contains('sleeve')) {
        // The cover travels horizontally, even when the new layout has a lower centre.
        const dy = full ? y : 0
        frames = [{translate:translate(x,dy)}, {translate:translate(0,dy)}]
      } else if (el.classList.contains('playback-glass')) {
        // Keep the bevel circular and let the glass renderer sample the moving backdrop.
        frames = [
          {translate:translate(old.left-now.left,old.top-now.top), width:old.width+'px', height:old.height+'px'},
          {translate:'0px 0px', width:now.width+'px', height:now.height+'px'},
        ]
      } else if (el.classList.contains('volume-control')) {
        frames = [{opacity:0}, {offset:.7,opacity:0}, {opacity:1}]
      } else if (el.classList.contains('position') && Math.abs(x) > now.width / 2) {
        // The slider changes sides across the play button. Fade through that crossing.
        frames = [
          {translate:translate(x,y), scale:String(old.width/now.width)+' 1', opacity:start.seekOpacity},
          {offset:.14, opacity:0}, {offset:.88, opacity:0},
          {translate:'0px 0px', scale:'1', opacity:1},
        ]
      } else {
        const line = el.classList.contains('line-content')
        const dx = line ? x - verseX : el === label && leftAligned ? old.left - now.left : x
        const dy = line ? y - verseY : y
        // A lyric may wrap to a different number of rows. Avoid stretching the glyphs.
        const reflow = line && (ratio < .72 || ratio > 1.38)
        const scale = el === verse || reflow ? 1 : ratio
        frames = [
          {translate:translate(dx,dy), scale:String(scale), opacity:reflow ? .42 : 1},
          {translate:'0px 0px', scale:'1', opacity:1},
        ]
      }
      motions.current.push(el.animate(frames, move))
    }
  }, [full,available,reducedMotion])
  return {stage, full, toggle}
}
