import assert from 'node:assert/strict'
import { translateLyrics } from '../src/translations.ts'
import { parseLyrics, lineAt, bestMatch, lyricsfileLrc, normalizeSong, fetchLyrics,
  searchCatalog, rank, fetchPlain, findRecordings, vocalReferences } from '../src/lyrics.ts'
const sheet = parseLyrics('\uFEFF[ar:Тест]\n[offset:+200]\n[00:04.30][00:14.30]Волна\n[00:08.215]<00:08.215>Синий <00:09.10>свет\n[00:12,6]Город')
assert(sheet.timed)
assert.deepEqual(sheet.lines.map(l=>l.text),['Волна','Синий свет','Город','Волна'])
assert.equal(lineAt(sheet.lines,4),-1)
assert.equal(lineAt(sheet.lines,4.1),0)
assert.equal(lineAt(sheet.lines,8.015),1)
assert.equal(lineAt(sheet.lines,14.2),3)
assert.equal(lineAt(sheet.lines,6),0)
assert.equal(lineAt(sheet.lines[1].words,9),1)
assert.equal(parseLyrics('Текст\nбез разметки').timed,false)
assert.equal(parseLyrics('[00:01]a\n[00:01]b').lines[0].text,'a\nb')
assert.equal(parseLyrics('[00:02.30]\n[00:08.25]пауза').lines.length,2)
assert.equal(parseLyrics('[00:02.30]\n[00:03.25]короткая').lines.length,1)
const song = {title:'Лето',artist:'Группа',duration:179,album:'Test'}
const a = {trackName:song.title,artistName:song.artist,albumName:'',duration:179,plainLyrics:'Простой текст'}
const b = {...a, syncedLyrics:'[00:10]Слова',duration:181}
assert.equal(bestMatch([a,b],song).text,b.syncedLyrics)
assert.equal(bestMatch([{...b,artistName:'Другое имя'},{...b,duration:320}],song).text,'')
assert.equal(bestMatch([a],song).text,a.plainLyrics)
assert.equal(bestMatch([{...a,instrumental:true,plainLyrics:null}],song).instrumental,true)
console.log('PASS lyrics timing, offset, multiple tags, lyrics matching')
const yaml = [
  "version: '1.0'",'metadata:','  title: Лето','lines:',
  '- text: Синий свет','  start_ms: 230','  end_ms: 1200','  words:',
  "  - text: 'Синий '",'    start_ms: 230','  - text: свет','    start_ms: 570',
  "- text: 'I''m testing'","  start_ms: 1300","  words:",
  "  - text: 'I''m '",'    start_ms: 1300','  - text: "testing"','    start_ms: 1825',
  '- text: Конец','  start_ms: 60128','plain: |-','  Синий свет',
].join('\n')
for (const sample of [yaml,yaml.replace(/\n([ -].+)$/gm, '\n  $1')]) {
  const parsed = parseLyrics(lyricsfileLrc(sample))
  assert.equal(parsed.lines.length,3)
  assert.equal(parsed.lines[0].words[1].at,.57)
  assert.equal(parsed.lines[0].words[0].text,'Синий ')
  assert.equal(parsed.lines[1].words[0].text,"I'm ")
  assert.equal(parsed.lines[2].at,60.128)
}
assert.equal(lyricsfileLrc('lines:\n- text: !bad\n  start_ms: 230'),'')
assert.equal(bestMatch([{...b,lyricsfile:yaml.replace('start_ms: 230','start_ms: non-number')}],song).text,b.syncedLyrics)
assert.equal(bestMatch([{...b,lyricsfile:yaml,hasWordSync:false}],song).text,b.syncedLyrics)
for (const [title,artist,want] of [
  ['Lady Gaga - Abracadabra (Official Audio)','LadyGagaVEVO','Abracadabra'],
  ['Bad Romance (Official Music Video)','Lady Gaga - Topic','Bad Romance'],
  ['Poker Face (main version)','Леди Гага','Poker Face'],
  ['Lady Gaga — Poker Face | YouTube','YouTube','Poker Face'],
  ['Bad Romance — Lady Gaga','Lady Gaga','Bad Romance'],
]) {
  const media = normalizeSong({...song,title,artist})
  assert.deepEqual([media.title,media.artist],[want,'Lady Gaga'])
}
const v2 = {id:34,trackName:song.title,artistName:song.artist,albumName:'Слова',duration:179,hasWordSync:true}
assert.equal(rank([b,v2,{...v2,id:35,trackName:'Лето (Remix)'},{...v2,id:36,duration:202}],song)[0],v2)
assert.deepEqual(rank([{...v2,trackName:'Лето (Remix)'},{...v2,duration:202}],song),[])
assert.equal(rank([{...v2,duration:188},b],song)[0],b)
assert.equal(rank([v2,b],song,'lines')[0],b)
assert.equal(rank([b,v2],song,'words')[0],v2)
assert.equal(rank([{...b,trackName:'Лёто (официальный клип)',artistName:'Гость, Группа'}],song).length,1)
assert.equal(rank([{...b,trackName:'Лето (Live)'},{...b,artistName:'Группировка'}],song).length,0)
const crossfade = {...song,source:'Spotify.exe',duration:167}
assert.equal(rank([v2],crossfade)[0],v2)
assert.equal(rank([v2],{...crossfade,source:'YandexMusic.exe'}).length,0)
assert.equal(rank([v2],{...crossfade,artist:''}).length,0)
const featTitle = {...song,title:'Лето (feat. Гость)'}
assert.equal(rank([{...b,artistName:'Группа & Другой'}],featTitle).length,0)
assert.equal(rank([{...b,artistName:'Гость & Группа'}],featTitle).length,1)
assert.equal(rank([{...v2,trackName:'Лето (Live)'},{...v2,duration:185},{...v2,artistName:'Другие'}],crossfade).length,0)
assert.equal(normalizeSong({...song,title:'Лето (совм. Гость)'}).title,'Лето')
assert.equal(normalizeSong({...song,title:'Лето (Without You)'}).title,'Лето (Without You)')
const complete = '[00:00]Строка одна\n[00:04]Вторая строка\n[00:08]Третья строка\n[00:12]Четвёртая строка\n[00:16]Дальше\n[00:20]И ещё'
assert.equal(bestMatch([{...b,syncedLyrics:complete,lyricsfile:yaml}],song).text,complete)
assert.equal(bestMatch([{...v2,lyricsfile:yaml},b],song,'lines').text,b.syncedLyrics)
assert.equal(lyricsfileLrc(yaml.replace("'Синий '","'Синий'")),lyricsfileLrc(yaml))
console.log('PASS word timings, invalid data fallback, title cleanup, recording selection')

const realFetch = globalThis.fetch
const signal = new AbortController().signal
const calls = []
let replies
globalThis.fetch = async (url, opts) => {
  assert.equal(opts.credentials,'omit')
  assert.equal(opts.referrerPolicy,'no-referrer')
  const addr = new URL(url)
  calls.push(addr)
  if (addr.hostname === 'lrclib.net') assert.match(opts.headers['Lrclib-Client'],/^VITRA /)
  const response = replies.shift()
  assert.notEqual(response,undefined)
  return response instanceof Response ? response : Response.json(response)
}
try {
  replies = [[v2,{...v2,id:7,hasWordSync:false,hasPlainLyrics:true}],{...v2,lyricsfile:yaml,syncedLyrics:b.syncedLyrics}]
  const result = await fetchLyrics(song,signal)
  assert.equal(result.text,lyricsfileLrc(yaml))
  assert.deepEqual(calls.map(c=>c.pathname),['/api/v2/search','/api/get/34'])
  assert.equal(calls[0].searchParams.get('artist_name'),song.artist)
  assert.equal(calls[0].searchParams.get('track_name'),song.title)
  assert(!calls[0].searchParams.has('album_name'))
  replies = [[],[b]]
  assert.equal((await fetchLyrics(song,signal)).text,b.syncedLyrics)
  assert.equal(calls.at(-1).searchParams.get('q'),'Группа Лето')
  const line = {...v2,id:35,hasWordSync:false,hasSyncedLyrics:true}
  replies = [[v2,line],{...line,syncedLyrics:b.syncedLyrics}]
  assert.equal((await fetchLyrics(song,signal,'lines')).text,b.syncedLyrics)
  assert.equal(calls.at(-1).pathname,'/api/get/35')
  const hit = {...song,artist:'Группа feat. Гость'}
  replies = [[],[],[{...b,artistName:'Гость'}]]
  assert.equal((await fetchLyrics(hit,signal,'lines')).text,b.syncedLyrics)
  assert.equal(calls.at(-1).searchParams.get('artist_name'),'Гость')
  replies = [[b,{...b,artistName:'Группа & Гость'}]]
  assert.deepEqual((await fetchLyrics(song,signal,'lines')).recording.guests,['Гость'])
  const marked = '[Куплет: Гость]\nТест\n[Куплет: Группа]\nПродолжение'
  replies = [[{...b,id:34},{...b,id:35,plainLyrics:marked},{...b,id:36,plainLyrics:marked},
    {...b,id:37,trackName:'Лето (Live)',plainLyrics:marked+'!'}]]
  assert.deepEqual(await vocalReferences(hit,{id:34},['Группа','Гость'],signal),[{text:marked,credits:['Группа']}])
  assert.equal(calls.at(-1).pathname,'/api/search')
  const alt = '[00:01][Группа] Тест\n[00:04][Гость] Продолжение'
  replies = [[{...b,id:34},{...b,id:71,artistName:'Группа & Гость',syncedLyrics:alt}]]
  assert.deepEqual(await vocalReferences(song,{id:34},['Группа'],signal),[{text:alt,credits:['Группа','Гость']}])
  replies = [[{...b,id:34},{...b,id:71,artistName:'Группа',plainLyrics:marked}]]
  assert.deepEqual(await vocalReferences(song,{id:34},['Группа'],signal),[{text:marked,credits:['Группа']}])
  replies = [[b],[v2],{...v2,lyricsfile:yaml}]
  assert.equal((await fetchLyrics(song,signal,'words')).text,lyricsfileLrc(yaml))
  replies = [[v2,{...v2,id:36},{...v2,id:37}], new Response(null,{status:404}),
    {...v2,id:36,lyricsfile:'bad'}, {...v2,id:37,lyricsfile:yaml}]
  assert.equal((await fetchLyrics(song,signal)).text,lyricsfileLrc(yaml))
  replies = [[{...v2,hasWordSync:false,instrumental:true}],[],[{...b,artistName:'Другой'},b]]
  assert.equal((await fetchLyrics(song,signal,'lines')).text,b.syncedLyrics)
  assert.equal(calls.at(-1).searchParams.has('artist_name'),false)
  replies = [[],[v2,line]]
  assert.deepEqual((await findRecordings(song,signal,'lines')).map(r=>r.id),[35,34])
  replies = [[b],new Response(null,{status:500})]
  assert.equal((await fetchLyrics(song,signal)).text,b.syncedLyrics)
  assert.equal(replies.length,0)
  console.log('PASS priority, expanded search, missing records, manual order, usable fallback after server error')
  replies = [new Response(null,{status:404}),[b]]
  assert.equal((await searchCatalog('Лето',signal))[0].trackName,'Лето')
  assert.equal(calls.at(-1).pathname,'/api/search')
  replies = [[b,{...b,artistName:'Другая группа'}]]
  assert.equal((await fetchLyrics({...song,artist:''},signal)).text,'')
  replies = [new Response(null,{status:429,headers:{'Retry-After':'60'}})]
  await assert.rejects(searchCatalog('Лето',signal),/подождать/)
  const before = calls.length
  await assert.rejects(searchCatalog('Лето',signal),/подождать/)
  assert.equal(calls.length,before)
  assert(calls.every(c=>c.hostname==='lrclib.net'))
  replies = [{lyrics:'Paroles de la chanson Test par Art\r\n Первая строка\nВторая строка  '},new Response(null,{status:404})]
  assert.equal(await fetchPlain('A/B','One + Two?',signal),'Первая строка\nВторая строка')
  assert.equal(calls.at(-1).href,'https://api.lyrics.ovh/v1/A%2FB/One%20%2B%20Two%3F')
  await assert.rejects(fetchPlain('A','Test',signal),/нет текста/)
  await assert.rejects(fetchPlain('..','Test',signal),/Укажите/)
  console.log('PASS LRCLIB v2, v1, retry, ambiguous title, rate limit, explicit lyrics.ovh')
} finally { globalThis.fetch = realFetch }

// No IndexedDB in Node. Translation should still use the in-memory cache.
try {
  const requests = []
  let answer
  globalThis.fetch = async (url,options) => {
    const {hostname,searchParams} = new URL(url)
    assert.equal(hostname,'translate.googleapis.com')
    assert.equal(options.method,'POST')
    assert.equal(options.credentials,'omit')
    assert.equal(options.referrerPolicy,'no-referrer')
    const lines = options.body.getAll('q')
    requests.push({lines,source:searchParams.get('sl'),target:searchParams.get('tl')})
    return answer(lines)
  }
  const controller = new AbortController()
  const results = []
  const run = (text,target='ru',start=0) =>
    translateLyrics(parseLyrics(text),target,start,controller.signal,map=>results.push(map))
  answer = () => Response.json([['Синий зонт','en'],['Привет','fr'],['Я в метро','ru'],null,['VITRA','en']])
  await run('Blue umbrella\n[Chorus]\nBlue umbrella\nВода\n…\n123\nBonjour\nЯ в метро ABC\nNo result\nVITRA')
  assert.deepEqual(requests,[{source:'auto',target:'ru',lines:['Blue umbrella','Bonjour','Я в метро ABC','No result','VITRA']}])
  assert.deepEqual([...results.at(-1)],[['Blue umbrella','Синий зонт']])
  await run('Blue umbrella\nСиний зонт')
  assert.equal(requests.length,1)
  assert.deepEqual([...results.at(-1)],[['Blue umbrella','Синий зонт']])
  answer = () => Response.json(['Light','(Water)'])
  await run('Свет\nВода\nBlue umbrella','en')
  assert.deepEqual(requests.at(-1),{source:'ru',target:'en',lines:['Свет','Вода']})
  assert.deepEqual([...results.at(-1)],[['Свет','Light'],['Вода','Water']])
  const before = results.length
  answer = () => Response.json([['Чужая строка','en']])
  await run('First\nSecond')
  assert.equal(results.length,before)
  answer = () => new Response(null,{status:503})
  await assert.rejects(run('First\nSecond'))
  assert.equal(results.length,before)
  answer = lines => Response.json(lines.map(text=>['Строка '+text.split(' ')[1],'en']))
  const many = Array.from({length:51},(_,i)=>'Row '+i).join('\n')
  await run(many,'ru',32)
  assert.deepEqual(requests.slice(-3).map(r=>r.lines.length),[24,24,3])
  assert.equal(requests.at(-3).lines[2],'Row 32')
  assert.equal(results.at(-1).size,51)
  assert.equal(results.at(-1).get('Row 0'),'Строка 0')
  answer = () => { controller.abort(); return Response.json([['Опоздал','en']]) }
  await run('Late')
  assert.equal(results.length,before+3)
  console.log('PASS translation directions, per-line language, cache, partial results, failed/misaligned batches and cancellation')
} finally { globalThis.fetch = realFetch }
