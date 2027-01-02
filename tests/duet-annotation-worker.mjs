import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {parseLyrics} from '../src/lyrics.ts'
import {selectAmllCandidates,amllMatch} from '../src/amllCandidates.ts'

// Run the actual TS worker in Node with inert synthetic fetch and postMessage.
registerHooks({resolve(specifier,context,next){try{return next(specifier,context)}catch(error){if(specifier.startsWith('./')&&!specifier.endsWith('.ts'))return next(specifier+'.ts',context);throw error}}})
const song={source:'Spotify.exe',title:'Synthetic lanterns',artist:'Alpha',album:'Fixture',duration:283.4,
  trackId:'spotify:track:'+'A'.repeat(22),isrc:'USABC2300001',artists:['Alpha',{name:'Beta',aliases:['Béta Stage']}]}
const recording={title:song.title,artist:'Alpha',album:song.album,duration:song.duration,id:100}
const sheet=parseLyrics('[00:04]A paper kite rests\n[00:25]The quiet lamp glows\n[00:41]Silver dust falls')
const marked='[Vocal: Alpha]\nA paper kite rests\n[Vocal: Beta]\nThe quiet lamp glows\nSilver dust falls'
const contradictory='[Vocal: Alpha]\nA paper kite rests\nThe quiet lamp glows\n[Vocal: Beta]\nSilver dust falls'
const plain='A paper kite rests\nThe quiet lamp glows\nSilver dust falls'
const make=(id,extra={})=>({metadata:[['musicName',[song.title]],['artists',['Alpha','Beta']],['album',[song.album]],...Object.entries(extra)],rawLyricFile:id})
const exact='101-123-AbCdEf01.ttml', fallback='102-123-AbCdEf02.ttml', other='103-123-AbCdEf03.ttml', wrongIsrc='104-123-AbCdEf04.ttml', exact2='105-123-AbCdEf05.ttml'
const exactId=song.trackId.slice('spotify:track:'.length), wrongId='B'.repeat(22)
const rows=[make(fallback),make(other,{spotifyId:[wrongId]}),make(wrongIsrc,{spotifyId:[exactId],isrc:['USABC2300002']}),
  make(exact,{spotifyId:[wrongId,exactId],isrc:['USABC2300002',song.isrc]}),make(exact2,{spotifyId:[exactId],isrc:[song.isrc]})]
const idsOnly='106-123-AbCdEf06.ttml', aliasOnly='107-123-AbCdEf07.ttml', wrongTitle='108-123-AbCdEf08.ttml'
const extended=[...rows,make(idsOnly,{isrc:['USABC2300002','us-abc-23-00001']}),
  {metadata:[['musicName',[song.title]],['artists',['Alpha, Béta Stage']],['album',[song.album]],['isrc',[song.isrc]]],rawLyricFile:aliasOnly},
  {metadata:[['musicName',[song.title+' (Remix)']],['artists',['Alpha','Beta']],['album',[song.album]],['spotifyId',[exactId]]],rawLyricFile:wrongTitle},
  make('../not-a-file.ttml',{spotifyId:[exactId]})]
const candidates=selectAmllCandidates(extended.map(r=>JSON.stringify(r)).join('\n'),{song,recording,sheet})
assert.deepEqual(candidates.slice(0,2).map(c=>c.rank),[0,0]);assert.equal(candidates[2]?.rank,1)
assert(candidates.some(c=>c.file===aliasOnly||c.file===idsOnly),'ISRC-only exact recording ranked above generic metadata')
assert(!candidates.some(c=>[wrongTitle,wrongIsrc,other,'../not-a-file.ttml'].includes(c.file)))
assert.equal(amllMatch(new Map([['spotifyId',[wrongId]]]),{song,recording,sheet},false),null,'embedded explicit wrong Spotify ID cannot override chosen index row')
assert.equal(amllMatch(new Map([['isrc',['USABC2300002']]]),{song,recording,sheet},false),null,'embedded contrary ISRC rejected')
assert.equal(amllMatch(new Map([['musicName',[song.title+' (Live)']]]),{song,recording,sheet},false),null,'embedded wrong edition rejected')
assert(amllMatch(new Map(),{song,recording,sheet},false),'legacy file without optional embedded metadata remains supported')
console.log('PASS pure AMLL exact identifiers, separator/alias, rank, embedded mismatches and unsafe filename rejection')
const calls=[], posts=[]
const base='https://raw.githubusercontent.com/amll-dev/amll-ttml-db/refs/heads/main/'
const realFetch=globalThis.fetch
const oldSelf=globalThis.self
let indexRows=rows
let iteration=0
async function worker(caches) {
  globalThis.self={postMessage:msg=>posts.push(msg),caches}
  calls.length=0;posts.length=0
  await import('../src/duet.worker.ts?fixture='+ ++iteration)
  return async data=>{await globalThis.self.onmessage({data});return posts.at(-1)}
}
const initial={input:{song,recording,sheet},online:true,community:true,metadataOnline:false}
globalThis.fetch=async (url,opts)=>{
  assert(url.startsWith(base));assert.equal(opts.credentials,'omit');assert.equal(opts.referrerPolicy,'no-referrer')
  calls.push(url)
  if(url.endsWith('.jsonl'))return new Response(indexRows.map(r=>JSON.stringify(r)).join('\n'))
  assert(url.includes('/raw-lyrics/'),'only existing opted-in raw-file endpoint')
  return new Response('synthetic XML '+url.slice(base.length))
}
try {
  let send=await worker()
  const off=await send({...initial,online:false,community:false})
  assert.equal(off.result,null);assert.deepEqual(calls,[])
  assert(!posts.some(p=>p.lookup||p.creditsLookup),'disabled network produces no lookup request')
  console.log('PASS actual worker network disabled, no invented roles or calls')

  send=await worker()
  assert((await send({...initial,community:false})).lookup)
  const notCommunity=await send({references:[]})
  assert.equal(notCommunity.result,null);assert.deepEqual(calls,[],'AMLL requires explicit community opt in')
  console.log('PASS actual worker AMLL opt-in boundary')

  send=await worker()
  assert((await send(initial)).lookup)
  let event=await send({references:[]})
  assert(event.xml.includes(exact)||event.xml.includes(exact2),'matching exact Spotify ID and ISRC prioritized over generic fallback')
  const firstFile=event.xml.includes(exact)?exact:exact2
  event=await send({ttml:plain})
  assert(event.xml.includes(firstFile===exact?exact2:exact),'unmarked exact candidate does not stop alternate exact lookup')
  event=await send({ttml:marked})
  while(event.xml)event=await send({ttml:plain})
  assert.deepEqual(event.result?.rows.map(r=>r[0]?.side),['left','right','right'])
  assert(!calls.some(u=>u.endsWith(other)||u.endsWith(wrongIsrc)),'known conflicting identifiers never download')
  console.log('PASS actual worker exact Spotify/ISRC priority, multiple IDs, unmarked candidate fallback and incorrect ID rejection')

  send=await worker()
  await send(initial);event=await send({references:[]})
  event=await send({ttml:marked})
  assert(event.xml,'two exact candidate files must be compared even after first full allocation')
  event=await send({ttml:contradictory})
  while(event.xml)event=await send({ttml:plain})
  assert.deepEqual(event.result?.rows.map(r=>r[0]?.side),['left',undefined,'right'],'two conflicting exact AMLL files cannot silently choose one role')
  console.log('PASS actual worker compares competing exact AMLL files and preserves unknown conflict')

  const items=new Map(), fakeCache={open:async()=>({match:async key=>items.get(key)?.clone(),put:async(key,value)=>{items.set(key,value.clone())}})}
  send=await worker(fakeCache)
  await send(initial);await send({references:[]})
  assert(calls.some(url=>url.endsWith('.jsonl')))
  send=await worker(fakeCache)
  await send(initial);await send({references:[]})
  assert(!calls.some(url=>url.endsWith('.jsonl')),'cached fresh index reused across workers')
  assert(calls.some(url=>url.endsWith('.ttml')),'new track still gets matching role evidence')
  console.log('PASS actual worker scoped public index cache reused, no redundant index network request')
} finally {globalThis.fetch=realFetch;if(oldSelf===undefined)delete globalThis.self;else globalThis.self=oldSelf}
