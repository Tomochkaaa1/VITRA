import assert from 'node:assert/strict'
import {trustedSpotifySong} from '../src/catalogIdentity.ts'
import {bestMatch,parseLyrics} from '../src/lyrics.ts'
import {layout} from '../src/duet.ts'
import {verifiedSpotifyImage} from '../src/artworkPolicy.ts'

const raw={source:'Spotify.exe',title:'Synthetic late catalog',artist:'Alpha',album:'Fixture',duration:265.042,position:26}
const item={title:raw.title,artist:'Alpha & Beta',album:raw.album,duration:283.4,trackId:'spotify:track:'+'A'.repeat(22),artists:['Alpha','Beta'],catalogVerified:true,image:'e'.repeat(40)}
const exact=trustedSpotifySong(raw,item)
assert(exact,'trusted catalog metadata must attach to current Spotify track')
assert.equal(exact.duration,283.4)
assert.equal(raw.duration,265.042,'raw playback duration must never be mutated')
assert.equal(raw.position,26)
assert.equal(exact.trackId,item.trackId)
assert.deepEqual(exact.artists?.map(a=>typeof a==='string'?a:a.name),['Alpha','Beta'])
assert.equal(trustedSpotifySong(raw,undefined),null)
assert.equal(trustedSpotifySong({...raw,trackId:'spotify:track:'+'B'.repeat(22)},item),null,'reject a mismatched known raw track ID')
assert.equal(trustedSpotifySong({...raw,isrc:'USABC2300001'},{...item,isrc:'USABC2300002'}),null,'reject conflicting recording identifiers')
assert.equal(trustedSpotifySong(raw,{...item,isrc:'malformed'}),null)
assert.equal(trustedSpotifySong(raw,{...item,catalogVerified:false})?.duration,283.4,'trusted local Player URI metadata remains useful without remote API')
for(const variant of [
  {...item,trackId:undefined,artists:undefined,catalogVerified:undefined},
  {...item,trackId:'spotify:local:Alpha:Fixture:Song:283'},
  {...item,trackId:'spotify:episode:'+'A'.repeat(22)},
  {...item,trackId:'spotify:track:not-a-valid-track'},
  {...item,title:'Another track'},
  {...item,title:raw.title+' (Remix)'},
  {...item,artist:'Gamma & Delta',artists:['Gamma','Delta']},
  {...item,album:'Different edition'},
  {...item,duration:960},
]) assert.equal(trustedSpotifySong(raw,variant),null,'reject stale, local, non-track, malformed or different edition metadata')
for(const source of ['YandexMusic.exe','Firefox.exe','com.spotify.music|Spotify'])
  assert.equal(trustedSpotifySong({...raw,source},item),null,'do not trust Windows bridge metadata on other sources')

const text='[Vocal: Alpha]\n[00:04]A paper kite rests\n[Vocal: Beta]\n[00:25]The quiet lamp glows'
const entry={trackName:raw.title,artistName:'Alpha & Beta',albumName:raw.album,duration:283.4,id:626,syncedLyrics:text}
assert(!bestMatch([entry],raw,'lines')?.text,'wrong playback-only duration cannot select distant full match')
const selected=bestMatch([entry],exact,'lines')
assert.equal(selected?.text,text)
const wrongWindow={...entry,duration:295.4}
assert(!bestMatch([wrongWindow],exact,'lines')?.text,'exact Spotify catalog duration must not apply a legacy +12s crossfade approximation')
assert.equal(layout({song:exact,recording:{...selected.recording,duration:295.4},sheet:parseLyrics(text)}),null,'duet identity rejects wrong exact duration despite legacy Spotify window')
assert.equal(bestMatch([{...entry,duration:277.042}],raw,'lines')?.text,text,'raw playback-only legacy crossfade grace remains available')
assert.deepEqual(layout({song:exact,recording:selected.recording,sheet:parseLyrics(text)})?.rows.map(r=>r[0]?.side),['left','right'])
assert.equal(layout({song:exact,sheet:parseLyrics('[00:04]A paper kite rests\n[00:25]The quiet lamp glows')}),null,'metadata never assigns unmarked lyrics')
assert(!verifiedSpotifyImage({...raw,queue:{current:item}}),'existing artwork duration guard unchanged')
const original={...raw,duration:283.4,artist:item.artist,queue:{current:item}}
assert.equal(verifiedSpotifyImage(original),item.image,'matching original cover remains available')
console.log('PASS Spotify trusted catalog identity, full duration/artist exact lyric selection, no invented roles or mutations, rejected stale and mismatched metadata, unchanged cover guard')
