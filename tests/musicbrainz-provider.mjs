import assert from 'node:assert/strict'
import {createMusicBrainzProvider,musicBrainzVocalCredits} from '../src/musicBrainzCredits.ts'

const key='11111111-1111-4111-8111-111111111111'
const second='22222222-2222-4222-8222-222222222222'
const song={title:'Example Song',artist:'Primary Artist',album:'Example Album',duration:180}
const credit=(name,joinphrase='')=>({name,artist:{name},joinphrase})
const relation=(name,type,attributes=[])=>({artist:{name},type,'target-type':'artist',attributes})
const record={
  id:key,title:song.title,length:180000,'artist-credit':[
    credit('Primary Artist',' feat. '),credit('Guest Artist',' & '),credit('Producer Artist')
  ],releases:[{title:song.album,status:'Official'}],relations:[
    relation('Primary Artist','vocal',['lead vocals']),relation('Guest Artist','vocal',['guest']),
    relation('Hidden Singer','vocal',['solo']),relation('Producer Artist','producer'),
    relation('Backing Only','vocal',['guest','background vocals']),relation('Instrument Player','instrument',['guitar']),
    relation('Unspecified Vocal','vocal',[]),relation('Coauthor','writer')
  ]
}
const signal=new AbortController().signal
function mock(rows=[record],detail=record,now=()=>0){
  const calls={search:0,lookup:0}
  const provider=createMusicBrainzProvider({
    search:async query=>{calls.search++;assert.equal(query.title,song.title);return {recordings:rows}},
    lookup:async id=>{calls.lookup++;assert.equal(id,rows[0].id);return detail}
  },now)
  return {calls,provider}
}
{
  const {provider,calls}=mock(), entries=await provider(song,signal)
  assert.deepEqual(entries.map(c=>[c.name,c.role]),[
    ['Primary Artist','vocalist'],['Guest Artist','vocalist'],['Hidden Singer','vocalist']
  ])
  assert.deepEqual(await provider(song,signal),entries)
  assert.deepEqual(calls,{search:1,lookup:1},'identical metadata uses positive cache')
}
{
  const {provider}=mock([record],{...record,relations:[]})
  const entries=await provider(song,signal)
  assert.equal(entries.find(c=>c.name==='Guest Artist').role,'featured')
  assert(entries.every(c=>c.role!=='vocalist'),'structured credit alone is a hint, not confirmed singer')
}
for (const bad of [
  {...record,title:'Different Song'}, {...record,title:'Example Song (Remix)'},
  {...record,disambiguation:'live at a concert'}, {...record,disambiguation:'instrumental'},
  {...record,length:185000}, {...record,releases:[{title:'Other Album'}]}, {...record,releases:[]},
  {...record,'artist-credit':[credit('Wrong Artist')]}, {...record,length:null}, {...record,id:'https://example.test'},
]) {
  const {provider,calls}=mock([bad])
  assert.deepEqual(await provider(song,signal),[],'mismatched recording rejected')
  assert.equal(calls.lookup,0,'no lookup for unmatched candidates')
}
{
  const {provider,calls}=mock([record,{...record,id:second}])
  assert.deepEqual(await provider(song,signal),[])
  assert.equal(calls.lookup,0,'ambiguous same-title same-duration candidates rejected')
}
for(const detail of [{...record,id:second},{...record,length:184000}]){
  const {provider}=mock([record],detail)
  assert.deepEqual(await provider(song,signal),[],'revalidate lookup metadata')
}
{
  const isrc='USABC2400001'
  const {provider}=mock([record],{...record,isrcs:[isrc]})
  assert((await provider({...song,isrc},signal)).some(c=>c.name==='Hidden Singer'))
  const {provider:wrong}=mock([record],{...record,isrcs:['USABC2400002']})
  assert.deepEqual(await wrong({...song,isrc},signal),[])
}
{
  let time=0
  const {provider,calls}=mock([],record,()=>time)
  await provider(song,signal);time+=1000;await provider(song,signal)
  assert.equal(calls.search,1,'empty result cached')
  time+=86_400_000;await provider(song,signal)
  assert.equal(calls.search,2,'negative cache expires')
}
{
  let queries=0
  const provider=createMusicBrainzProvider({
    search:async()=>{queries++;if(queries===1)throw Error('offline');return {recordings:[]}},
    lookup:async()=>{throw Error('unexpected lookup')}
  })
  await assert.rejects(provider(song,signal),/offline/)
  assert.deepEqual(await provider(song,signal),[])
  assert.equal(queries,2,'transient failure not negative cached')
}
{
  let lookup=0
  const cancelled=new AbortController()
  const provider=createMusicBrainzProvider({
    search:async()=>{cancelled.abort();return {recordings:[record]}},
    lookup:async()=>{lookup++;return record}
  })
  await assert.rejects(provider(song,cancelled.signal),{name:'AbortError'})
  assert.equal(lookup,0,'track cancellation prevents second request')
  await assert.rejects(provider(song,cancelled.signal),{name:'AbortError'})
}
{
  const {provider,calls}=mock()
  assert.deepEqual(await provider({...song,duration:0},signal),[])
  assert.deepEqual(await provider({...song,title:'Example Song (Instrumental)'},signal),[])
  assert.equal(calls.search,0,'insufficient or instrumental song never triggers metadata request')
  assert.deepEqual(await musicBrainzVocalCredits(song,signal),[],'non-native execution never calls remote provider')
}
{
  let lookup=0
  const provider=createMusicBrainzProvider({
    search:async()=>({count:20,recordings:[record]}),
    lookup:async()=>{lookup++;return record}
  })
  assert.deepEqual(await provider(song,signal),[])
  assert.equal(lookup,0,'incomplete search page cannot establish unique match')
}
console.log('PASS MusicBrainz exact recording, explicit lead/guest vs backing/producer, ambiguous/edition/ISRC validation, positive/negative cache, abort and offline fallback')
