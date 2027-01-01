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
window.Spicetify.Queue.prevTracks[1].contextTrack.metadata.image_url = 'spotify:image:'+id
window.Spicetify.Queue.nextTracks[0].contextTrack.metadata.image_small_url = 'https://i.scdn.co/image/'+id
window.Spicetify.Queue.nextTracks[1].contextTrack.metadata.image_url = 'https://example.com/image/'+id
socket.onmessage({data:'server'})
const {current,previous,next} = JSON.parse(sent.pop())
assert.deepEqual(current,{title:'C',artist:'VITRA',duration:175})
assert.deepEqual(previous.map(t=>t.title),[...'123456AB'])
assert.deepEqual(next.map(t=>t.title),[...'DEFGHIJK'])
assert.deepEqual([previous[0].image,next[0].image,next[1].image],[id,id,undefined])
socket.onmessage({data:'another process'})
assert(closed)
assert.deepEqual(sent,['client'])
console.log('PASS local Spotify pairing, metadata and eight tracks on each side')
