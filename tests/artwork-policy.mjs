import assert from 'node:assert/strict'
import {exactCoverMatch, corroboratedCover, preferHD} from '../src/artworkPolicy.ts'

const track = {title:'Song',artist:'Artist',album:'Album',duration:180}
assert(exactCoverMatch(track,{...track,duration:182}))
assert(!exactCoverMatch(track,{...track,title:'Song (Remastered)'}))
assert(!exactCoverMatch(track,{...track,artist:'Artist & Guest'}))
assert(!exactCoverMatch(track,{...track,album:'Album - Single'}))
assert(!exactCoverMatch(track,{...track,duration:184}))
assert(!exactCoverMatch({...track,album:''},{...track,album:''}))
assert(!exactCoverMatch({...track,duration:0},{...track,duration:0}))
const sample = value => new Uint8ClampedArray(8*8*4).fill(value)
const promo = {side:1600,sample:sample(0)}
const apple = {side:1200,sample:sample(180),origin:'iTunes'}
const deezer = {side:1200,sample:sample(185),origin:'Deezer'}
assert(!corroboratedCover(apple,[apple]),'different Apple regions are not independent')
assert(!corroboratedCover(deezer,[{...apple,sample:sample(0)}]))
assert(!corroboratedCover(deezer,[{...apple,side:100}]))
assert(corroboratedCover(deezer,[apple]))
assert(!preferHD(promo,apple,false))
assert(preferHD(promo,deezer,true),'verified catalog art replaces a larger promo frame')
assert(!preferHD({side:1600,sample:sample(180)},apple,false),'preserve higher resolution matching local cover')
assert(preferHD({side:300,sample:sample(180)},apple,false),'normal HD upgrade remains')
assert(preferHD(undefined,apple,false),'catalog fallback remains')
console.log('PASS exact metadata, independent cover agreement, promo replacement and normal fallback')

// Matched active service IDs cannot be silently reused on the next song.
const image = 'e'.repeat(40)
const current = {title:'Song',artist:'Artist',duration:180,image}
const media = {...track,source:'Spotify.exe',queue:{current}}
const {verifiedSpotifyImage,spotifyFrameCrop,matchesSpotifyFrame}=await import('../src/artworkPolicy.ts')
assert.equal(verifiedSpotifyImage(media),image)
assert.equal(verifiedSpotifyImage({...media,source:'ru.yandex.music'}),undefined)
assert.equal(verifiedSpotifyImage({...media,title:'Song (Live)'}),undefined)
assert.equal(verifiedSpotifyImage({...media,duration:190}),undefined)
assert.equal(verifiedSpotifyImage({...media,queue:{current:{...current,artist:'Different Artist'}}}),undefined)
assert.equal(verifiedSpotifyImage({...media,queue:{current:{...current,album:'Wrong edition'}}}),undefined)
assert.equal(verifiedSpotifyImage({...media,queue:{current:{...current,album:track.album}}}),image)
assert.equal(verifiedSpotifyImage({...media,queue:{current:{...current,image:'https://example.test/a'}}}),undefined)
assert.equal(verifiedSpotifyImage({...media,queue:{current:{...current,duration:undefined}}}),undefined)

const card = new Uint8ClampedArray(32*32*4)
for(let y=0;y<32;y++)for(let x=0;x<32;x++){
  const i=(y*32+x)*4
  const square=y<25&&x>=4&&x<28
  const footer=y>=27&&y<=29&&x>=9&&x<=21
  card.set(square||footer?[250,250,250,255]:[69,26,41,255],i)
}
assert(spotifyFrameCrop(card),'detect conservative synthetic Spotify card layout')
const legitimateCard=new Uint8ClampedArray(32*32*4).fill(170)
for(let i=3;i<legitimateCard.length;i+=4)legitimateCard[i]=255
assert(!spotifyFrameCrop(legitimateCard),'ordinary album art should not trigger promotional crop')
const promoArt={side:1500,sample:sample(30),promoCrop:sample(250)}
assert(matchesSpotifyFrame(promoArt,{side:1200,sample:sample(250)}))
assert(!matchesSpotifyFrame(promoArt,{side:1200,sample:sample(80)}))
assert(!matchesSpotifyFrame(promoArt,{side:100,sample:sample(250)}))
assert(!matchesSpotifyFrame({side:1500,sample:sample(30)},{side:1200,sample:sample(250)}))
console.log('PASS verified original Spotify image and synthetic promotional frame rejection')

const {cacheVersion,cacheLifetime,cacheBudget,validCachedCover,evictedCoverKeys}=await import('../src/artworkCachePolicy.ts')
const now = Date.now()
const cacheRecord = (size,saved=now,created=now) => ({version:cacheVersion,created,saved,blob:new Blob([new Uint8Array(size)])})
assert.equal(cacheBudget(false),500*1024*1024)
assert.equal(cacheBudget(true),200*1024*1024)
assert(validCachedCover(cacheRecord(100),now))
assert(!validCachedCover({...cacheRecord(100),version:1},now),'legacy unverified cover invalidates')
assert(!validCachedCover(cacheRecord(100,now,now-cacheLifetime-1),now))
assert(!validCachedCover(cacheRecord(100,now,now+1),now))
assert(!validCachedCover(cacheRecord(0),now))
assert(!validCachedCover(undefined,now))
const entries=[
  {key:'old',value:cacheRecord(60,now-2000)},
  {key:'recent',value:cacheRecord(50,now-500)},
  {key:'used-again',value:cacheRecord(45,now,now-2500)},
  {key:'expired',value:cacheRecord(80,now,now-cacheLifetime-1)},
  {key:'legacy',value:{...cacheRecord(100),version:1}},
]
assert.deepEqual(evictedCoverKeys(entries,95,now),['expired','legacy','old'],'remove invalid + oldest-access first')
assert.deepEqual(evictedCoverKeys(entries,155,now),['expired','legacy'],'exact budget fit must retain valid records')
assert.deepEqual(evictedCoverKeys(entries,0,now),['expired','legacy','old','recent','used-again'])
console.log('PASS 500/200 MiB limits, cache version, 90-day expiry and last-access eviction')
