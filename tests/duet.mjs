import assert from 'node:assert/strict'
import {parseLyrics, lineAt, bestMatch} from '../src/lyrics.ts'
import {artistNames, layout, align, hasDialogue} from '../src/duet.ts'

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
const short = '[Лена]\nНовый день\nА за окном\n[Лена & Аня]\nСвет\nАня: Облака\n[Обе]\nСвет'
assert.deepEqual(sides(layout({song,sheet,reference:short})),['left','left','center','right','center'])
assert.deepEqual(sides(layout({song,sheet:parseLyrics(short,['Лена','Аня'])})),['left','left','center','right','center'])
assert.deepEqual([...artistNames({...song,title:'Письмо (совм. Аня)',artist:'Лена'}).values()],['Лена','Аня'])
assert.deepEqual([...artistNames({...song,title:'Письмо',artist:'Лена (feat. Аня)'}).values()],['Лена','Аня'])
assert.deepEqual([...artistNames({...song,artist:'Лена'},{artist:'Лена',title:'Письмо',guests:['Аня']}).values()],['Лена','Аня'])
const wal = parseLyrics('[00:01]M: Первая\n[00:03]F: Вторая\n[00:05]D: Вместе')
assert.deepEqual(sides(layout({song,sheet:wal})),['left','right','center'])
assert.equal(parseLyrics('M: Одна буква').lines[0].text,'M: Одна буква')
assert.equal(parseLyrics('Письмо: начало',['Лена']).lines[0].text,'Письмо: начало')
const partial = parseLyrics('[Интро: Аня]\nНовый день\n[Куплет]\nА за окном\nСвет\nОблака\nСвет')
// A contradictory embedded credit must not be overwritten by the companion.
assert.deepEqual(sides(layout({song,sheet:partial,recording})),[undefined,'left','center','right','center'])
console.log('PASS short labels, Russian credits, Walaoke and incomplete embedded annotations')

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
const reply = layout({song:{...song,artist:'Лена'},sheet:call,reference:'[Vocal: Лена]\nДень\n[Vocal: Аня]\nДень\n[Vocal: Лена]\nСвет'})
assert(hasDialogue(reply))
assert.equal(reply.rows[0][0].echo.start,5)
assert.equal(reply.rows[0][0].echo.voice.side,'right')
assert.equal(reply.rows[0][0].echo.voice.backing,undefined)
assert.equal(reply.rows[1][0].name,'Лена')
assert.equal(layout({song,sheet:call,reference:'[Vocal: Лена]\nДень\nДень\nСвет'}),null)
console.log('PASS simultaneous words, backing, three vocalists, stable sides, names and backwards seek')

// Spotify's MAYHEM release reports only one artist. A different duration
// requires stronger evidence than the usual seven of eight matching cues.
const mayhem={title:'Die With A Smile',artist:'Lady Gaga',album:'MAYHEM',duration:240}
const shorter={...mayhem,id:38798955,duration:239}
const cues=[9.2,29.4,44.8,85,106.9,122.3,190.9,227.3].map(at=>({at,text:'Test'}))
const match=(lines,track=mayhem,record=shorter)=>layout({song:track,recording:record,sheet:{timed:true,lines}})
assert.deepEqual(sides(match(cues)),['right','right','right','left','center','center',undefined,undefined])
assert.equal(match(cues.slice(1)),null)
assert.equal(match(cues.map(l=>({...l,at:l.at+1}))),null)
assert.equal(match(cues,{...mayhem,title:'Die With A Smile (Live)'}),null)
assert.equal(match(cues,{...mayhem,artist:'Another singer'}),null)
assert.equal(match(cues,{...mayhem,duration:195}),null)
assert.equal(match(cues,mayhem,{...shorter,duration:310}),null)
const phone = {title:'Telephone',artist:'Lady Gaga',album:'The Fame Monster (Deluxe Edition)',duration:209}
const late = [24.3,47.9,63.0,94.8,133.9,149.8,181.3,214.3].map(at=>({at,text:'Test'}))
const callPlan=match(late,phone,{...phone,id:6838213,duration:211})
assert.equal(callPlan.rows[0][0].side,'left')
assert.equal(callPlan.rows[3][0].side,'right')
assert.equal(callPlan.rows[7][0],null)
console.log('PASS Spotify single-artist credits, shorter release and incorrect edition rejection')

const only = {...song,artist:'Лена'}
const single = parseLyrics('[ar: Лена & Аня]\n[00:01][Лена] День\n[00:02][Аня] Ночь',['Лена'])
assert.deepEqual(sides(layout({song:only,sheet:single})),['left','right'])
assert.deepEqual(sides(layout({song:only,sheet:parseLyrics('[Голос 1]\nДень\n[Голос 2]\nНочь')})),['left','right'])
assert.equal(layout({song:only,sheet:parseLyrics('[Verse 1]\nДень\n[Verse 2]\nНочь')}),null)
assert.equal(layout({song:only,sheet:parseLyrics('[ar: Лена & Аня]\nДень\nНочь')}),null)
assert.equal(layout({song:only,sheet:parseLyrics('[Vocal: Лена]\nДень\nНочь')}),null)
assert.deepEqual(sides(layout({song:only,sheet:parseLyrics('День\nНочь'),
  reference:'[Лена]\nДень\n[Аня]\nНочь',referenceCredits:['Лена','Аня']})),['left','right'])
const hidden = {title:'Никому не говори!',artist:'GSPD',duration:174,album:'MYЗЛО'}
const timestamps = [6.8,27,45.6,51.9,76.2,104.3,132.4,150.9,157].map(at=>({at,text:'Test'}))
const local = layout({song:hidden,sheet:{timed:true,lines:timestamps}})
assert.deepEqual(sides(local),[undefined,'right','right','right','right','left','right','right',undefined])
assert.equal(local.rows[1][0].name,'DEAD BLONDE')
assert.equal(local.rows[3][0].name,'DEAD BLONDE')
assert.equal(local.rows[4][0].name,undefined)
assert.equal(local.rows[5][0].name,'GSPD')
assert.equal(layout({song:hidden,sheet:{timed:true,lines:timestamps.slice(1)}}),null)
assert.equal(layout({song:{...hidden,artist:''},sheet:{timed:true,lines:timestamps}}),null)
assert.equal(layout({song:{...hidden,title:'Никому не говори! (Remix)'},sheet:{timed:true,lines:timestamps}}),null)
assert.equal(layout({song:{...hidden,artist:'DEAD BLONDE'},sheet:{timed:true,lines:timestamps}}).rows[1][0].side,'right')
console.log('PASS one credited artist, independent voice labels, hidden vocalist, local cues, solos and remix rejection')

// Deterministic attribution and version isolation.
import {candidate} from '../src/duet.ts'
import {combine, corrected, readCorrections} from '../src/vocalLayout.ts'
import {rank} from '../src/lyrics.ts'
for (const artist of ['Лена with Аня','Лена×Аня','Лена Ft. Аня & Лена']) {
  assert.deepEqual([...artistNames({...song,artist}).values()],['Лена','Аня'])
}
for (const artist of ['Simon & Garfunkel','Florence & The Machine','Earth, Wind & Fire','Mumford & Sons']) {
  assert.deepEqual([...artistNames({...song,artist}).values()],[artist])
}
const band={...song,artist:'North & South',artists:['North & South',{name:'Guest',role:'featured'},
  {name:'DJ',role:'remixer'},{name:'Beat',role:'producer'},{name:'Keys',role:'instrumentalist'}]}
assert.deepEqual([...artistNames(band).values()],['North & South','Guest'])
assert.deepEqual([...artistNames({...song,artist:'Лена',album:'Письмо (feat. Аня)'}).values()],['Лена','Аня'])
assert.deepEqual([...artistNames({...song,artist:'Лена (prod. Витя)'}).values()],['Лена'])
assert.equal(layout({song:band,sheet:parseLyrics('[Verse: North & South]\nDay\n[Verse: DJ]\nNight')}),null)
const structured={...song,artists:[{name:'Лена',role:'primary',aliases:['Léna']},{name:'Аня',role:'featured',aliases:['Ann']}]}
const scoped=parseLyrics('[Verse 1 — LENA]\nПервая\n\nВторая')
const inline=parseLyrics('[00:01][Verse 1 — LENA] Первая\n[00:02]Вторая\n[00:03][Chorus：ANN] Третья\n[00:04][Outro: All] Конец')
const tagged=layout({song:structured,sheet:inline})
assert.deepEqual(sides(tagged),['left',undefined,'right','center'])
assert.deepEqual(tagged.attribution.map(l=>l.state),['single_performer','unknown','single_performer','multiple_performers'])
assert.equal(tagged.rows[0][0].name,'Лена')
assert.equal(tagged.rows[2][0].name,'Аня')
assert.equal(scoped.lines[1].section,undefined)
assert.equal(parseLyrics('[Verse: Лена]\nРаз\n[Chorus]\nДва').lines[1].section,'Chorus')
console.log('PASS structured groups, featured artists, non-vocal credits, aliases, section boundaries and inline labels')

const track={...song,trackId:'track:1',isrc:'ZZ-TST-01-00001'}
for (const change of [{album:'Live at City Hall'},{album:'The Remixes'},{trackId:'track:2'},{isrc:'ZZ-TST-01-00002'},
   {artist:'Другой'},{duration:185},{title:'Письмо (Acoustic)'}]) {
  const alt={...track,...change,reference}
  assert.equal(layout({song:track,sheet,recording:alt}),null)
}
assert.equal(rank([{...base,albumName:'Live at City Hall'}],song).length,0)
const typo=parseLyrics('Слева горизонт\nЗелёные деревья шумят\nСправа огни')
const matching='[Verse: Лена]\nСлева горизонт\nЗеленые деревя шумят\n[Verse: Аня]\nСправа огни'
const fuzzy=layout({song,sheet:typo,reference:matching})
assert.deepEqual(sides(fuzzy),['left','left','right'])
assert(fuzzy.attribution[1].score>=76 && fuzzy.attribution[1].score<fuzzy.attribution[0].score)
assert.equal(align([{text:'деревья'}],[{text:'деревя',section:'Verse: Лена'}])[0],undefined)
const duo=parseLyrics('Первый\nПовтор\nВторой\nПовтор')
const repeated=layout({song,sheet:duo,reference:'[Verse: Лена]\nПервый\nПовтор\n[Verse: Аня]\nВторой\nПовтор'})
assert.deepEqual(sides(repeated),['left','left','right','right'])
const part1=candidate({song,sheet:duo,reference:'[Verse: Лена]\nПервый\nПовтор\n[Chorus]\nВторой\nПовтор'})
const part2=candidate({song,sheet:duo,reference:'[Intro]\nПервый\nПовтор\n[Verse: Аня]\nВторой\nПовтор'})
assert.deepEqual(sides(combine([part1,part2],['Лена','Аня'])),['left','left','right','right'])
assert.equal(combine([part1],['Лена','Аня']),null)
assert.equal(align([{text:'one '.repeat(1300)}],[{text:'two '.repeat(1300),section:'Vocal: Ник'}])[0],undefined)
console.log('PASS edition, ID, duration, album, neighboring anchors, fuzzy scores and complementary evidence')

const saved=readCorrections('{"0:0":["Аня"],"1:0":[],"2:0":["Лена","Аня"],"100:9":["error"],"3:0":[false]}',duo)
assert.deepEqual(sides(corrected(duo,repeated,[],saved)),['right',undefined,'center','right'])
assert.deepEqual(sides(repeated),['left','left','right','right'])
assert.equal(corrected(duo,repeated,[],{}),repeated)
assert.equal(corrected(duo,null,[],{'1:0':[]}),null)
assert.equal(corrected(duo,null,[],{'0:0':['Лена']}).attribution[1].state,'unknown')
console.log('PASS explicit unknown, manual precedence, reset, invalid corrections and unannotated fallback')
