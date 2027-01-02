import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {runInNewContext} from 'node:vm'

const script = await readFile(new URL('../spotify/vitra-queue.js', import.meta.url), 'utf8')
const sent = []
let socket, closed = false
class MockSocket {
  constructor(url) {
    assert.equal(url,'ws://127.0.0.1:47936')
    socket = this
  }
  send(body) { sent.push(body) }
  close() { closed = true }
}
const item = title => ({contextTrack:{metadata:{title,artist_name:'VITRA',duration:'175000',extra:'ignored'}}})
const window = {}
runInNewContext(script.replace('VITRA_PAIRING_KEYS','client:server'),{window,WebSocket:MockSocket})
socket.onopen()
assert.deepEqual(sent,['client'])
socket.onmessage({data:'server'})
assert.equal(sent.pop(),'null')
window.Spicetify = {Queue:{
  track:item('C').contextTrack, prevTracks:[...'0123456AB'].map(item), nextTracks:[...'DEFGHIJKL'].map(item),
}}
const id = 'a'.repeat(40)
window.Spicetify.Queue.track.metadata.image_small_url='spotify:image:'+'b'.repeat(40)
window.Spicetify.Queue.track.metadata.image_large_url='spotify:image:'+'d'.repeat(40)
window.Spicetify.Queue.track.metadata.album_title='Current album'
Object.assign(window.Spicetify.Queue.nextTracks[2].contextTrack.metadata,{image_small_url:'spotify:image:'+'b'.repeat(40),image_large_url:'spotify:image:'+'d'.repeat(40),album_title:'Neighbor album'})
window.Spicetify.Queue.prevTracks[1].contextTrack.metadata.image_url = 'spotify:image:'+id
window.Spicetify.Queue.nextTracks[0].contextTrack.metadata.image_small_url = 'https://i.scdn.co/image/'+id
window.Spicetify.Queue.nextTracks[1].contextTrack.metadata.image_url = 'https://example.com/image/'+id
socket.onmessage({data:'server'})
const {current,previous,next} = JSON.parse(sent.pop())
assert.deepEqual(current,{title:'C',artist:'VITRA',duration:175,album:'Current album',image:'d'.repeat(40)})
assert.deepEqual(previous.map(t=>t.title),[...'123456AB'])
assert.deepEqual(next.map(t=>t.title),[...'DEFGHIJK'])
assert.deepEqual([previous[0].image,next[0].image,next[1].image],[id,id,undefined])
assert.equal(next[2].image,'b'.repeat(40),'neighbor map index must not switch to full-size artwork')
assert.equal(next[2].album,undefined,'only current track needs release metadata')
socket.onmessage({data:'another process'})
assert(closed)
assert.deepEqual(sent,['client'])
console.log('PASS local Spotify pairing, metadata and eight tracks on each side')


// Optional current-only catalog enrichment never blocks a queue reply.
const replies=[]
let catalogSocket
class CatalogSocket {
  constructor(url) {assert.equal(url,'ws://127.0.0.1:47936');catalogSocket=this}
  send(body){replies.push(body)}
  close(){}
}
let clock=10_000
class FakeDate extends Date {static now(){return clock}}
const catalogTrack=(letter,title='Synthetic track',artist='Alpha')=>({
  uri:'spotify:track:'+letter.repeat(22),
  metadata:{title,artist_name:artist,artist_uri:'spotify:artist:'+'P'.repeat(22),duration:'283400',album_title:'Fixture'}
})
let active=catalogTrack('A')
const pending=[]
const requests=[]
const spotify={
  Player:{data:{item:active},getDuration:()=>265042},
  Queue:{track:active,prevTracks:[{contextTrack:catalogTrack('P','Prev')}],nextTracks:[{contextTrack:catalogTrack('N','Next')}]},
  CosmosAsync:{get:url=>{requests.push(url);return new Promise((resolve,reject)=>pending.push({resolve,reject}))}}
}
runInNewContext(script.replace('VITRA_PAIRING_KEYS','client:server'),{window:{Spicetify:spotify},WebSocket:CatalogSocket,Date:FakeDate})
catalogSocket.onopen()
assert.equal(replies.pop(),'client')
const poll=()=>{catalogSocket.onmessage({data:'server'});return JSON.parse(replies.pop())}
const flush=()=>new Promise(resolve=>setImmediate(resolve))
const setActive=(entry,queueEntry=entry)=>{active=entry;spotify.Player.data={item:entry};spotify.Queue.track=queueEntry}
const api=(entry,overrides={})=>({
  type:'track',id:entry.uri.split(':')[2],uri:entry.uri,is_local:false,name:entry.metadata.title,
  artists:[{name:'Alpha'},{name:'Beta'}],duration_ms:283400,album:{name:'Fixture'},
  external_ids:{isrc:'USABC2300001'},...overrides
})
let reply=poll()
assert.equal(reply.current.trackId,active.uri)
assert.equal(reply.current.duration,283.4,'structured duration takes priority over shorter playback accessor')
assert.equal(reply.current.catalogVerified,undefined,'local data is not a successful API result')
assert.equal(reply.previous[0].trackId,undefined)
assert.equal(reply.next[0].trackId,undefined)
await flush()
assert.deepEqual(requests,['https://api.spotify.com/v1/tracks/'+'A'.repeat(22)])
poll()
await flush()
assert.equal(requests.length,1,'pending lookup must not trigger duplicate request')
pending.shift().resolve(api(active))
await flush()
reply=poll()
assert.deepEqual(reply.current.artists,['Alpha','Beta'])
assert.equal(reply.current.isrc,'USABC2300001')
assert.equal(reply.current.catalogVerified,true)
assert.equal(reply.current.duration,283.4)
assert.equal(reply.current.artist,'Alpha','existing queue primary artist remains unchanged')
await flush()
assert.equal(requests.length,1,'verified current catalog cached')

clock+=1100
const b=catalogTrack('B','Different song')
b.metadata.duration='265042' // a shortened structured span is also possible
setActive(b)
reply=poll()
assert.equal(reply.current.trackId,b.uri)
assert.equal(reply.current.duration,265.042)
await flush()
assert.equal(requests.at(-1),'https://api.spotify.com/v1/tracks/'+'B'.repeat(22))
pending.shift().resolve(api(b))
await flush()
reply=poll()
assert.equal(reply.current.duration,283.4,'official exact current track can repair bounded short metadata duration')
assert.equal(reply.current.catalogVerified,true)

clock+=1100
const c=catalogTrack('C','Stale song')
setActive(c)
poll()
await flush()
assert.equal(requests.at(-1),'https://api.spotify.com/v1/tracks/'+'C'.repeat(22))
const d=catalogTrack('D','New song')
setActive(d)
pending.shift().resolve(api(c))
await flush()
reply=poll()
assert.equal(reply.current.trackId,d.uri)
assert.equal(reply.current.catalogVerified,undefined,'old catalog reply cannot attach to new track')
assert.equal(reply.current.artists,undefined)
clock+=1100
poll()
await flush()
assert.equal(requests.at(-1),'https://api.spotify.com/v1/tracks/'+'D'.repeat(22))
pending.shift().reject(Error('503'))
await flush()
const count=requests.length
poll()
await flush()
assert.equal(requests.length,count,'failed current lookup is not retried on every poll')

clock+=1100
const staleQueue=catalogTrack('E','Queue entry')
setActive(catalogTrack('F','Player entry'),staleQueue)
reply=poll()
assert.equal(reply.current.trackId,undefined,'Queue and active Player URI must agree')
await flush()
assert.equal(requests.length,count)
for (const uri of ['spotify:local:Artist:Album:Track:180','spotify:ad:123','spotify:episode:'+'Z'.repeat(22)]) {
  const local={uri,metadata:{title:'Noncatalog item',artist_name:'Alpha',duration:'180000'}}
  setActive(local)
  assert.equal(poll().current.trackId,undefined)
  await flush()
}
assert.equal(requests.length,count,'no catalog request for local/ad/episode')

clock+=1100
const e=catalogTrack('E','Explicit local credits')
e.metadata['artist_name:1']='Beta'
e.metadata['artist_uri:1']='spotify:artist:'+'Q'.repeat(22)
setActive(e)
reply=poll()
assert.deepEqual(reply.current.artists,['Alpha','Beta'])
assert.equal(reply.current.catalogVerified,undefined)
await flush()
pending.shift().resolve(api(e,{id:'X'.repeat(22)}))
await flush()
assert.equal(poll().current.catalogVerified,undefined,'relinked/wrong ID cannot mark local hints as official')
console.log('PASS Spotify exact active URI, full structured duration, bounded shorter span correction, catalog cache/failure/stale protection and neighbor/local/ad rejection')
