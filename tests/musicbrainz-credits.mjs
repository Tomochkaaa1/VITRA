import assert from 'node:assert/strict'
import {createMusicBrainzProvider} from '../src/musicBrainzCredits.ts'

const id='11111111-2222-4333-8444-555555555555'
const id2='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
const song={title:'Synthetic sample',artist:'Alpha',album:'Fixture',duration:180,source:'YandexMusic.exe',trackId:'PRIVATE-LOCAL-ID',isrc:'US-TST-27-00001'}
const credit=(name,joinphrase='',canonical=name)=>({name,joinphrase,artist:{name:canonical}})
const relation=(name,attributes,type='vocal',alias)=>({type,'target-type':'artist',artist:{name},attributes,'target-credit':alias})
const match={id,title:song.title,length:180500,'artist-credit':[credit('Alpha')],releases:[{title:'Fixture',status:'Official'}],isrcs:['USTST2700001']}
const detail={...match,relations:[
  relation('Beta',['guest','lead vocals'],'vocal','Béta Artist'),
  relation('Choir',['guest','backing vocals']),
  relation('Engineer',['guest'],'producer'),
  relation('Keys',[],'instrument'),
  relation('Generic voice',[]),
]}
const signal=()=>new AbortController().signal
const names=entries=>entries.map(e=>typeof e==='string'?e:e.name)
let now=1000,searches=[],lookups=[]
let searchReply={recordings:[match]},lookupReply=detail
let searchFailure=false
const provider=createMusicBrainzProvider({
  async search(query,sig){sig.throwIfAborted(); searches.push(query);if(searchFailure)throw Error('503');return searchReply},
  async lookup(mbid,sig){sig.throwIfAborted();lookups.push(mbid);return lookupReply}
},()=>now)

const credits=await provider(song,signal())
assert.deepEqual(names(credits),['Alpha','Beta'],'only main credited artist and verified guest lead')
assert.deepEqual(credits[1].aliases,['Béta Artist'])
assert.equal(credits[1].role,'vocalist')
assert.deepEqual(Object.keys(searches[0]).sort(),['album','artist','isrc','title'])
assert.deepEqual(searches[0],{title:'Synthetic sample',artist:'Alpha',album:'Fixture',isrc:'USTST2700001'})
assert(!JSON.stringify(searches).includes('PRIVATE-LOCAL-ID'),'do not transmit local session track ID')
assert.deepEqual(await provider({...song,source:'Spotify.exe'},signal()),credits,'same recording can reuse metadata across services')
assert.equal(searches.length,1)
assert.equal(lookups.length,1)
now+=8*86400000
await provider(song,signal())
assert.equal(searches.length,2,'positive entries expire')
const different={...song,title:'Different sample',isrc:undefined}
searchReply={recordings:[]}
assert.deepEqual(await provider(different,signal()),[])
assert.deepEqual(await provider(different,signal()),[])
assert.equal(searches.length,3,'negative result cached')
now+=2*86400000
await provider(different,signal())
assert.equal(searches.length,4,'negative entry has shorter expiry')
const failed={...different,title:'Transient sample'}
searchFailure=true
await assert.rejects(provider(failed,signal()),/503/)
searchFailure=false
await provider(failed,signal())
assert.equal(searches.length,6,'transient 503 never cached')

async function testReply(search,lookup,expected=[],input=song) {
  let n=0
  const get=createMusicBrainzProvider({search:async()=>search,lookup:async()=>{n++;return lookup}})
  assert.deepEqual(names(await get(input,signal())),expected)
  return n
}
assert.equal(await testReply({recordings:[{...match,disambiguation:'remix'}]},detail),0)
assert.equal(await testReply({recordings:[{...match,disambiguation:'cover'}]},detail),0)
assert.equal(await testReply({recordings:[{...match,releases:[{title:'Another edition'}]}]},detail),0)
assert.equal(await testReply({recordings:[{...match,length:187000}]},detail),0)
assert.equal(await testReply({recordings:[{...match,'artist-credit':[credit('Other artist')]}]},detail),0)
assert.equal(await testReply({recordings:[match,{...match,id:id2}]},detail),0,'ambiguous alternate recording cannot be picked by rank order')
assert.equal(await testReply({count:13,recordings:[match]},detail),0,'truncated search cannot prove uniqueness')
assert.equal(await testReply({recordings:[match]},{...detail,id:id2}),1,'lookup ID must match search ID')
assert.equal(await testReply({recordings:[match]},{...detail,isrcs:['USTST2700002']}),1,'lookup ISRC mismatch rejected')
assert.equal(await testReply({recordings:[match]},{...detail,relations:[relation('Choir',['guest','backing vocals']),relation('Producer',[],'producer')]},['Alpha']),1)
const featured={...detail,'artist-credit':[credit('Alpha',' feat. '),credit('Béta Artist','','Beta')]}
assert.equal(await testReply({recordings:[featured]},featured,['Alpha','Béta Artist'],{...song,artist:'Alpha feat. Beta'}),1,'structured feature credit/canonical alias')
let lookupStarted=false
let release
const hold=new Promise(resolve=>{release=resolve})
const abortable=createMusicBrainzProvider({
  search:async()=>hold,
  lookup:async()=>{lookupStarted=true;return detail}
})
const controller=new AbortController()
const pending=abortable(song,controller.signal)
controller.abort()
release({recordings:[match]})
await assert.rejects(pending,/abort/i)
assert(!lookupStarted,'superseded song must not trigger detail lookup')
console.log('PASS MusicBrainz strict recording match, guest relations/aliases, excluded credits, ambiguity, ISRC, privacy, cache expiry, transient failure and cancellation')