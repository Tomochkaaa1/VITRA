// Opt-in network smoke test. No playback, lyric output or file downloads.
import assert from 'node:assert/strict'
import {fetchLyrics, parseLyrics} from '../src/lyrics.ts'
import {layout} from '../src/duet.ts'

const tracks = [
  ['Lady Gaga & Bruno Mars','Die With A Smile',252,'right'],
  ['Lady Gaga feat. Ariana Grande','Rain On Me',182,'left'],
  ['Lady Gaga ft. Beyoncé','Telephone',221,'left'],
  ['Lady Gaga, Bradley Cooper','Shallow',216,'right'],
  ['Lady Gaga','Poker Face',237,null],
]
const failures = []
for (const [artist,title,duration,first] of tracks) for (const priority of ['words','lines']) {
  const song = {title,artist,duration,album:''}
  try {
    const {text,recording} = await fetchLyrics(song,AbortSignal.timeout(25000),priority)
    const sheet = parseLyrics(text)
    const snapshot = structuredClone(sheet)
    const duet = layout({song,sheet,recording})
    const sides = duet?.rows.flat().map(v=>v?.side).filter(Boolean) || []
    console.log(title, priority, 'LRCLIB', recording?.id, sheet.lines.length, 'cues,',
      sheet.lines.filter(l=>l.words).length,'word-timed,',sides.length,'credited', [...new Set(sides)])
    assert(sheet.timed)
    assert.deepEqual(sheet,snapshot)
    if (first) {
      assert.equal(sides[0],first)
      assert(sides.includes('left') && sides.includes('right'))
    } else assert.equal(duet,null)
  } catch (e) { failures.push([title,priority,e.name,e.message.slice(0,120),e.cause?.code]) }
}
assert.deepEqual(failures,[])
