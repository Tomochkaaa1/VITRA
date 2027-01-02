import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {vocalReferences,parseLyrics} from '../src/lyrics.ts'
import {candidate,layout} from '../src/duet.ts'
import {combine} from '../src/vocalLayout.ts'

// All strings, identities and response bodies are synthetic. Never call real catalog APIs.
const song={source:'Spotify.exe',title:'Synthetic lanterns',artist:'Alpha',album:'Fixture',duration:283.4,
  trackId:'spotify:track:'+'A'.repeat(22),isrc:'USABC2300001',artists:['Alpha',{name:'Beta',aliases:['Béta Stage']}]}
const selected={id:100,title:song.title,artist:'Alpha',album:song.album,duration:song.duration}
const sheet=parseLyrics('[00:04]A paper kite rests\n[00:25]The quiet lamp glows\n[00:41]Silver dust falls')
const plain='A paper kite rests\nThe quiet lamp glows\nSilver dust falls'
const marked='[Verse: Alpha]\nA paper kite rests\n[Verse: Beta]\nThe quiet lamp glows\nSilver dust falls'
const aliasMarked=marked.replace('Verse: Beta','Verse: Béta Stage')
const contradictory='[Verse: Alpha]\nA paper kite rests\nThe quiet lamp glows\n[Verse: Beta]\nSilver dust falls'
const row={trackName:song.title,artistName:'Alpha & Beta',albumName:song.album,duration:song.duration,id:101,plainLyrics:marked,isrc:song.isrc}
const first={...row,id:100,artistName:'Alpha',plainLyrics:plain}
const sides=result=>result?.rows.map(r=>r[0]?.side)
const refs=async()=>vocalReferences(song,selected,['Alpha','Beta'],new AbortController().signal)
const makeLayout=source=>source && candidate({song,recording:selected,sheet,reference:source.text,referenceCredits:source.credits,referenceRecording:source.recording,source:'LRCLIB'})
// Automatic negative evidence must be invalidated once for an improved search;
// durable user corrections retain their independent namespace.
const hook=readFileSync(new URL('../src/useDuet.ts',import.meta.url),'utf8')
assert.match(hook,/prefix='duet:8:'/)
assert.match(hook,/duet:\[1-8\]/)
assert.match(hook,/duet-edits:1:/)
console.log('PASS automatic negative cache migration, manual edit namespace unchanged')
const realFetch=globalThis.fetch
const requests=[]
let mock
const json=data=>Response.json(data)
const queryName=url=>url.searchParams.get('artist_name')||url.searchParams.get('q')||''
const fullCredit=url=>/Alpha.*Beta/i.test(queryName(url))
globalThis.fetch=async (url,options)=>{
  const target=new URL(url)
  assert.equal(target.hostname,'lrclib.net','no external provider')
  assert.equal(options.credentials,'omit')
  assert.equal(options.referrerPolicy,'no-referrer')
  requests.push(target)
  return mock(target,options)
}
try {
  mock=url=>json(fullCredit(url)?[{...row,artistName:'Alpha, Beta'}]:[first])
  const alternates=await refs()
  assert(alternates.some(r=>r.text===marked),'full collaboration query must find alternate marked transcript after unmarked primary result')
  assert(requests.some(fullCredit),'full artist credit used as a bounded alternate lookup')
  assert.deepEqual(sides(combine(alternates.map(makeLayout).filter(Boolean),['Alpha','Beta'])),['left','right','right'])
  console.log('PASS combined artist separator query finds alternate explicit roles without changing selected lyric sheet')

  requests.length=0
  mock=url=>{
    const id=Number(url.pathname.match(/\/get\/(\d+)$/)?.[1])
    if(id===102)return json({...row,id:102,plainLyrics:aliasMarked})
    if(id===103)return json({...row,id:103,trackName:song.title+' (Remix)',plainLyrics:contradictory})
    const meta={...row,id:102,plainLyrics:undefined,hasPlainLyrics:true}
    return json(url.pathname.includes('/v2/')?[first,meta,{...meta,id:103}]:[first])
  }
  const detailed=await refs()
  assert(detailed.some(r=>r.text===aliasMarked),'metadata-only alternate must be fetched and its explicit alias read')
  assert(requests.some(u=>u.pathname.endsWith('/get/102')),'bounded detail lookup happens when advertised')
  assert(!detailed.some(r=>r.text===contradictory),'detail result wrong edition must be rejected')
  assert.deepEqual(sides(combine(detailed.map(makeLayout).filter(Boolean),['Alpha','Beta'])),['left','right','right'])
  console.log('PASS metadata-only alternate detail, performer alias, revalidated detailed edition')

  requests.length=0
  mock=url=>json(queryName(url).includes('Béta Stage')?[{...row,id:109,artistName:'Alpha & Béta Stage',plainLyrics:aliasMarked}]:[first])
  const aliasOnly=await refs()
  assert(aliasOnly.some(r=>r.text===aliasMarked),'alternate verified performer alias query reaches candidate not indexed under common names')
  assert.deepEqual(sides(combine(aliasOnly.map(makeLayout).filter(Boolean),['Alpha','Beta'])),['left','right','right'])
  console.log('PASS verified alias search and label normalization')

  requests.length=0
  mock=url=>json([
    first, {...row,id:104,isrc:'USABC2300002',plainLyrics:contradictory},
    {...row,id:105,trackName:song.title+' (Live)',plainLyrics:contradictory},
    {...row,id:106,duration:295.4,plainLyrics:contradictory},
    {...row,id:107,artistName:'Gamma & Delta',plainLyrics:contradictory},row,
  ])
  const valid=await refs()
  assert(valid.some(r=>r.text===marked))
  assert(!valid.some(r=>r.text===contradictory),'conflicting ISRC, wrong edition, distant duration and other artists rejected')
  console.log('PASS known ISRC and exact Spotify recording filters reject false candidate variants')

  const shorter={...selected,duration:277.1}
  requests.length=0;mock=url=>json([row])
  const exactAlternate=await vocalReferences(song,shorter,['Alpha','Beta'],new AbortController().signal)
  assert(exactAlternate.some(r=>r.text===marked),'actual catalog duration supersedes tolerated mismatch in selected unmarked recording for alternate reference validation')
  const ref=exactAlternate.find(r=>r.text===marked)
  assert(ref.recording,'validated alternate reference metadata carried independently of selected timing record')
  assert.deepEqual(sides(combine([candidate({song,recording:shorter,sheet,reference:ref.text,referenceCredits:ref.credits,referenceRecording:ref.recording,source:'LRCLIB'})].filter(Boolean),['Alpha','Beta'])),['left','right','right'],'aligned exact alternate supplies annotations without changing original timing')
  console.log('PASS exact catalog alternative independently validated when selected timed recording differs modestly')

  requests.length=0
  mock=url=>json([row,{...row,id:108,plainLyrics:contradictory}])
  const conflict=await refs()
  const combined=combine(conflict.map(makeLayout).filter(Boolean),['Alpha','Beta'])
  assert.deepEqual(sides(combined),['left',undefined,'right'],'two independently aligned opposite voices remain unknown')
  assert.equal(layout({song,sheet}),null,'metadata and unmarked lyric sheet alone never assign speakers')
  console.log('PASS conflicting annotations remain unknown; metadata alone does not invent roles')

  requests.length=0
  const aborter=new AbortController();aborter.abort()
  await assert.rejects(vocalReferences(song,selected,['Alpha','Beta'],aborter.signal))
  assert.deepEqual(requests,[],'already cancelled lookup never reaches network')
  assert(!JSON.stringify(requests).includes('A paper kite'))
  console.log('PASS cancelled request has zero network calls')
  const switching=new AbortController();let started
  const begin=new Promise(resolve=>{started=resolve})
  mock=(_url,options)=>new Promise((resolve,reject)=>{
    started();options.signal.addEventListener('abort',()=>reject(options.signal.reason),{once:true})
  })
  const pending=vocalReferences(song,selected,['Alpha','Beta'],switching.signal)
  await begin; switching.abort()
  await assert.rejects(pending)
  assert.equal(requests.length,1,'in-flight source switch abort must avoid any next candidate query')
  console.log('PASS held request abort stops subsequent catalog calls')
} finally {globalThis.fetch=realFetch}
