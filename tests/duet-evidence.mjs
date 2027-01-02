import assert from 'node:assert/strict'
import {parseLyrics,bestMatch} from '../src/lyrics.ts'
import {artistNames,candidate,layout} from '../src/duet.ts'
import {combine,corrected} from '../src/vocalLayout.ts'

const song={title:'Synthetic sample',artist:'Alpha feat. Beta',album:'Fixture',duration:180,source:'YandexMusic.exe'}
const explicit='[Verse: Alpha]\n[00:04]A paper kite rests\n[Verse: Beta]\n[00:18]The quiet lamp glows'
const unmarked='[00:04]A paper kite rests\n[00:18]The quiet lamp glows'
const sides=plan=>plan?.rows.flat().map(voice=>voice?.side)
const names=plan=>plan?.rows.flat().map(voice=>voice?.name)
assert.deepEqual([...artistNames(song).values()],['Alpha','Beta'])
assert.equal(layout({song,sheet:parseLyrics(unmarked)}),null,'metadata never identifies a lyric line')
assert.deepEqual(sides(layout({song,sheet:parseLyrics(explicit)})),['left','right'])
assert.equal(layout({song,sheet:parseLyrics('[Verse 1]\nA paper kite rests\n[Verse 2]\nThe quiet lamp glows')}),null,'ordinary section labels are not singer labels')

const single={...song,artist:'Alpha'}
const withCatalog={...single,artists:[{name:'Alpha',role:'primary'},{name:'Beta',role:'vocalist',aliases:['Béta Artist']},{name:'Studio Crew',role:'producer'}]}
assert.deepEqual([...artistNames(withCatalog).values()],['Alpha','Beta'])
assert.equal(layout({song:withCatalog,sheet:parseLyrics(unmarked)}),null)
const aliases=parseLyrics('[00:04][Verse: Alpha] A paper kite rests\n[00:18][Verse: Béta Artist] The quiet lamp glows')
assert.deepEqual(names(layout({song:withCatalog,sheet:aliases})),['Alpha','Beta'])
assert.equal(layout({song:withCatalog,sheet:parseLyrics('[Verse: Alpha]\nA paper kite rests\n[Verse: Studio Crew]\nThe quiet lamp glows')}),null,'producer is not a singer')

const catalogue={trackName:song.title,artistName:song.artist,albumName:song.album,duration:186,syncedLyrics:explicit,id:42}
const selected=bestMatch([catalogue],song,'lines')
assert.equal(selected.recording.duration,186,'lyrics layer accepts exact identity with modest duration delta')
assert.deepEqual(sides(layout({song,sheet:parseLyrics(selected.text),recording:selected.recording})),['left','right'],'trusted explicit roles should survive accepted duration delta')
for(const mismatch of [{title:'Synthetic sample (Remix)'},{title:'Synthetic sample (Cover)'},{artist:'Someone Else'},{duration:220}]){
  assert.equal(layout({song,sheet:parseLyrics(explicit),recording:{...selected.recording,...mismatch}}),null,'reject a different recording')
}

const sheet=parseLyrics('A paper kite rests\nA bright lantern swings\nThe quiet lamp glows')
const first='[Verse: Alpha]\nA paper kite rests\nA bright lantern swings\n[Verse: Beta]\nThe quiet lamp glows'
const second='[Verse: Alpha]\nA paper kite rests\n[Verse: Beta]\nA bright lantern swings\nThe quiet lamp glows'
const plan1=candidate({song,sheet,reference:first,source:'LRCLIB'})
const plan2=candidate({song,sheet,reference:second,source:'AMLL'})
const disagreement=combine([plan1,plan2],['Alpha','Beta'])
assert.deepEqual(sides(disagreement),['left',undefined,'right'],'two conflicting sources leave one row unassigned')
const manual=corrected(sheet,disagreement,['Alpha','Beta'],{'1:0':['Beta']})
assert.deepEqual(sides(manual),['left','right','right'],'manual correction wins')
assert.deepEqual(sides(disagreement),['left',undefined,'right'],'manual override must not mutate evidence')
console.log('PASS synthetic performer metadata, no inferred roles, explicit aliases, duration mismatch, recording rejection, disagreement and manual precedence')
const verifiedCredits=[{name:'Alpha',role:'primary'},{name:'Beta',role:'vocalist',aliases:['Béta Artist']}]
assert.equal(layout({song:single,sheet:parseLyrics(unmarked),verifiedCredits}),null,'verified catalog participants are not lyric-line evidence')
const verifiedAlias=layout({song:single,sheet:aliases,verifiedCredits})
assert.deepEqual(names(verifiedAlias),['Alpha','Beta'],'verified alias maps trusted annotated vocalist')
assert.deepEqual(sides(verifiedAlias),['left','right'])
const unverifiedExtra=parseLyrics('[Verse: Alpha]\nA paper kite rests\n[Verse: Gamma]\nA bright lantern swings\n[Verse: Beta]\nThe quiet lamp glows')
const knownLayout=layout({song,sheet:unverifiedExtra,verifiedCredits})
assert.deepEqual(sides(knownLayout),['left',undefined,'right'],'one-off unknown performer must not replace a confirmed guest')
const backingOnly=parseLyrics('[Verse: Alpha]\nA paper kite rests\n[Background: Beta]\nThe quiet lamp glows')
assert.equal(layout({song,sheet:backingOnly,verifiedCredits}),null,'one lead plus backing alone is not a duet')
console.log('PASS verified guest/alias, metadata-only no layout, uncertain extra label, backing-only rejection')

const bareAlias=layout({song:single,sheet:parseLyrics(unmarked),verifiedCredits,source:'LRCLIB',reference:'[Alpha]\nA paper kite rests\n[Béta Artist]\nThe quiet lamp glows'})
assert.deepEqual(names(bareAlias),['Alpha','Beta'],'verified alias in a matched external bare label must resolve to canonical performer')
console.log('PASS verified MusicBrainz alias in secondary bare speaker tags')

const late=combine([disagreement,plan1],['Alpha','Beta'])
assert.deepEqual(sides(late),['left',undefined,'right'],'a third source cannot erase an earlier confirmed contradiction')
assert.deepEqual(sides(corrected(sheet,late,['Alpha','Beta'],{'1:0':['Beta']})),['left','right','right'],'manual override still resolves contradictory line')
console.log('PASS three-source disagreement is sticky until manual correction')

const communitySheet=parseLyrics('[00:04]A paper kite rests\n[00:18]The quiet lamp glows\n[00:30]A bright lantern swings\n[00:30]Silver dust')
const communityMarked='[Vocal: Alpha]\nA paper kite rests\n[Vocal: Beta]\nThe quiet lamp glows\n[Vocal: Alpha]\nA bright lantern swings\n[Background: Beta]\nSilver dust'
const communityPlan=layout({song:single,sheet:communitySheet,reference:communityMarked,source:'AMLL'})
assert.equal(communityPlan?.rows[1][0]?.name,'Beta','exact aligned secondary sole-credit hidden lead with second explicit part is recognized')
assert.equal(communityPlan?.rows[2][1]?.backing,true,'supporting explicitly annotated backing remains backing')
for(const ref of [communityMarked.replace('[Background: Beta]','[Background: Alpha]'),communityMarked.replace('[Vocal: Beta]','[Vocal: Alpha]'),communityMarked.replace('The quiet lamp glows','The unrelated sky moves')]) {
  assert.equal(layout({song:single,sheet:communitySheet,reference:ref,source:'AMLL'}),null,'one-off, backing-only or unrelated hidden lead must not be assigned')
}
assert.equal(layout({song,sheet:communitySheet,reference:communityMarked.replaceAll('Beta','Gamma'),source:'AMLL'}),null,'third unverified name must not override two credited singers')
console.log('PASS aligned AMLL explicit single-credit hidden duet, rejects one-off, backing-only, fuzzy and third unknown')
