// Opt-in network smoke test. No playback, lyric output or file downloads.
import assert from 'node:assert/strict'
import {fetchLyrics, parseLyrics} from '../src/lyrics.ts'
import {layout} from '../src/duet.ts'

const tracks = [
  ['Lady Gaga & Bruno Mars','Die With A Smile',252,'right'],
  ['Lady Gaga','Die With A Smile',240,'right','MAYHEM'],
  ['Lady Gaga feat. Ariana Grande','Rain On Me',182,'left'],
  ['Lady Gaga','Rain On Me',170,'left','Chromatica'],
  ['Lady Gaga ft. Beyoncé','Telephone',221,'left'],
  ['Lady Gaga','Telephone',209,'left','The Fame Monster (Deluxe Edition)'],
  ['Lady Gaga, Bradley Cooper','Shallow',216,'right'],
  ['Lady Gaga','Shallow',204,'right','A Star Is Born Soundtrack'],
  ['Lady Gaga','Poker Face',237,null],
  ['GSPD','Никому не говори!',174,'right','MYЗЛО'],
  ['GSPD','Никому не говори!',186,'right'],
  ['GSPD','Никому не говори!',185,'right','','Firefox'],
  ['PinkPantheress','Stateside + Zara Larsson',173,'center',''],
  ['PinkPantheress, Zara Larsson','Stateside + Zara Larsson',185,'center','', 'Firefox'],
  ['PinkPantheress','Stateside',168,null],
  ['Lady Gaga','Just Dance',231,'left','The Fame'],
  ['Lady Gaga','Sour Candy',146,'right','Chromatica'],
  ['Lady Gaga','Sine From Above',233,'left','Chromatica'],
  ['Lady Gaga','Starstruck',207,'left','The Fame'],
  ['ROSÉ','APT.',158,'left','rosie'],
  ['The Weeknd','Save Your Tears (Remix)',179,'left',''],
  ['DEAD BLONDE','Первая дискотека',181,'right',''],
  ['GSPD','Выпускница',157,'right',''],
  ['GSPD','У России три пути',154,'right',''],
]
const failures = []
for (const [artist,title,duration,first,album,source] of tracks) for (const priority of ['words','lines']) {
  const song = {title,artist,duration,album:album||'',source:source || (album===undefined?'YandexMusic.exe':'Spotify.exe')}
  try {
    const {text,recording} = await fetchLyrics(song,AbortSignal.timeout(25000),priority)
    const sheet = parseLyrics(text)
    const snapshot = structuredClone(sheet)
    const duet = layout({song,sheet,recording})
    const sides = duet?.rows.flat().map(v=>v?.side).filter(Boolean) || []
    console.log(title, priority, 'LRCLIB', recording?.id, sheet.lines.length, 'cues,',
      sheet.lines.filter(l=>l.words).length,'word-timed,',sides.length,'credited', [...new Set(sides)])
    assert(sheet.timed)
    if (title==='Никому не говори!') {
      if (priority==='words') assert(sheet.lines.some(l=>l.words))
      const at = t=>duet?.rows[sheet.lines.findIndex(l=>l.at>=t && l.at<t+2)]?.[0]
      assert.equal(at(26.6)?.name,'DEAD BLONDE')
      assert.equal(at(51)?.name,'DEAD BLONDE')
      assert.equal(at(104)?.name,'GSPD')
      for (const [i,line] of sheet.lines.entries()) {
        if (!line.text) continue
        if (line.at>=51 && line.at<79) assert.equal(duet.rows[i][0]?.side,'right')
        if (line.at>=103 && line.at<131) assert.equal(duet.rows[i][0]?.side,'left')
      }
      assert.equal(at(132)?.name,'DEAD BLONDE')
      assert.equal(at(157),null)
    }
    if (title==='Telephone') assert(sheet.lines.find(l=>l.text).at<12)
    assert.deepEqual(sheet,snapshot)
    if (first) {
      assert.equal(sides[0],first)
      assert(sides.includes('left') && sides.includes('right'))
    } else assert.equal(duet,null)
  } catch (e) { failures.push([title,priority,e.name,e.message.slice(0,120),e.cause?.code]) }
  await new Promise(done=>setTimeout(done,1300))
}
assert.deepEqual(failures,[])
