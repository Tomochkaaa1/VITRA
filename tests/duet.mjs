import assert from 'node:assert/strict'
import {parseLyrics, lineAt, bestMatch} from '../src/lyrics.ts'
import {artistNames, layout, align} from '../src/duet.ts'

const song = {title:'Письмо',artist:'Лена & Аня',album:'',duration:210}
const sheet = parseLyrics('[00:05]Новый день\n[00:12]А за окном\n[00:17]Свет\n[00:22]Облака\n[00:30]Свет')
const snapshot = structuredClone(sheet)
const reference = '[Verse 1: Лена]\nНовый,\nДЕНЬ! А за окном?\n[Chorus: Both]\nСвет\n[Verse 2: Аня]\nОблака\n[Chorus: Аня & Лена]\nСвет'
const sides = plan=>plan?.rows.flat().map(r=>r?.side)
for (const artist of ['Лена feat. Аня','Лена FT. Аня','Лена featuring Аня','Лена&Аня','Лена; Аня','Лена, Аня']) {
  assert.deepEqual([...artistNames({...song,artist}).values()],['Лена','Аня'])
  assert.equal(layout({song:{...song,artist},sheet}),null)
}
assert.deepEqual([...artistNames({...song,title:'Письмо (feat. Аня)',artist:'Лена'}).values()],['Лена','Аня'])
assert.deepEqual([...artistNames({...song,title:'Die With A Smile',artist:'Lady Gaga'}).values()],['Lady Gaga'])
assert.equal(layout({song,sheet,reference:'[Verse: Лена]\nНовый день\nА за окном\nСвет\nОблака\nСвет'}),null)
assert.equal(layout({song,sheet,reference:'[Verse: Лена]\nВетер в поле\n[Verse: Аня]\nНаша дорога'}),null)
assert.deepEqual(sides(layout({song,sheet,reference})),['left','left','center','right','center'])
assert.deepEqual(sheet,snapshot)
assert.deepEqual(sides(layout({song,sheet:parseLyrics(reference)})),['left','left','center','right','center'])
const base = {trackName:song.title,artistName:song.artist,duration:210,plainLyrics:reference,
  syncedLyrics:'[00:05]Новый день\n[00:12]А за окном\n[00:17]Свет\n[00:22]Облака\n[00:30]Свет'}
const {text,recording}=bestMatch([base],song)
assert.equal(text,base.syncedLyrics)
assert.deepEqual(sides(layout({song,sheet:parseLyrics(text),recording})),['left','left','center','right','center'])
console.log('PASS metadata is not evidence, section tags, line breaks, joint credit, LRCLIB companion transcript')

const conflicting = parseLyrics('[Verse: Лена]\nначало\n[Chorus: Лена]\nоблако\n[Chorus: Аня]\nоблако\n[Verse: Аня]\nтихий берег')
const omitted = parseLyrics('начало\nоблако\nтихий берег')
assert.deepEqual(align(omitted.lines,conflicting.lines),['Verse: Лена',undefined,'Verse: Аня'])
assert.deepEqual(sides(layout({song,sheet:omitted,reference:'[Verse: Лена]\nначало\n[Chorus: Лена, Аня & Both]\nоблако\n[Verse: Аня]\nтихий берег'})),['left',undefined,'right'])
assert.deepEqual(align(parseLyrics('начало облако\nоблако\nтихий берег').lines,conflicting.lines),
  [undefined,'Chorus: Аня','Verse: Аня'])
const modified = parseLyrics('Новый день\nА за окном\nДождь\nОблака\nСвет')
assert.deepEqual(sides(layout({song,sheet:modified,reference})),['left','left',undefined,'right','center'])
console.log('PASS repeated fragments, skipped refrain, unknown voices, mixed credits and mismatches')

const raw = ['[Куплет 1: Аня]','[00:02]<00:02>Мой <00:03>дом','[Вокал: Лена]','[00:02]<00:02>Тихий <00:04>лес',
  '[Бэк-вокал: Аня]','[00:02]Ветер','[Куплет 2: Ира]','[00:06]Поле','[00:09]Утро','[Bridge: Лена & Аня]',
  '[00:11]Вместе','[Interlude]','[00:15]Слова','[Verse: Аня]','[00:19]Конец'].join('\n')
const timed = parseLyrics(raw)
const plan = layout({song,sheet:timed})
assert(plan.multiple)
assert.deepEqual(sides(plan),['right','left','right','left','left','center',undefined,'right'])
assert.equal(plan.rows[0][2].backing,true)
assert.equal(plan.rows[1][0].name,'Ира')
assert.equal(plan.rows[2][0].name,undefined)
assert.equal(timed.lines[0].text,'Мой дом\nТихий лес\nВетер')
assert.equal(lineAt(timed.lines[0].parts[0].words,3.5),1)
assert.equal(lineAt(timed.lines[0].parts[1].words,3.5),0)
assert.equal(lineAt(timed.lines,19),5)
assert.equal(lineAt(timed.lines,2),0)
assert.equal(layout({song,sheet:parseLyrics('[00:01](Ветер)\n[00:02]Дождь')}),null)
const call = parseLyrics('[00:05]<00:05>День <00:06>(день)\n[00:10]Свет')
const answer = layout({song,sheet:call,reference:'[Verse: Лена]\nДень\n[Background: Аня]\nДень\n[Verse: Аня]\nСвет'})
assert.equal(answer.rows[0][0].echo.start,5)
assert.equal(answer.rows[0][0].echo.voice.side,'right')
assert.equal(answer.rows[0][0].echo.voice.backing,true)
assert.equal(call.lines[0].words[1].at,6)
assert.equal(layout({song,sheet:call,reference:'[Verse: Лена]\nДень (день)\n[Verse: Аня]\nСвет'}).rows[0][0].echo,undefined)
console.log('PASS simultaneous words, backing, three vocalists, stable sides, names and backwards seek')
