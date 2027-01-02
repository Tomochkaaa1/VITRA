import {artistNames, type DuetInput} from './duet.ts'
import {artistCredits, normalizeSong, type Song} from './lyrics.ts'
import {isSpotifyCatalogUri} from './catalogIdentity.ts'
import {compact, labelNames, nameKey, sameEdition} from './vocalMetadata.ts'

export type AmllInfo = Map<string,string[]>
export type AmllCandidate = {file:string; rank:number; exact:boolean}
const rawFile=/^\d{1,16}-[\w,-]{1,100}-[\w-]{8}\.ttml$/
const spotifyId=(value:string)=>value.replace(/^spotify:track:/,'')
const isrc=(value:string)=>value.replace(/[^A-Z0-9]/gi,'').toUpperCase()
const strings=(value:unknown):string[]=>Array.isArray(value) ? value.filter((s):s is string=>typeof s==='string' && s.length<=300).slice(0,32) : []
const namesOf=(song:Song)=>labelNames(song).map(nameKey)
const titleOf=(title:string)=>compact(normalizeSong({title,artist:'',album:'',duration:0}).title)

// Normalize only the verified current catalogue ID for metadata comparison.
// This helper does not construct a new source URL or request content.
export function amllSpotifyId(song:Song):string|null {
  return /spotify/i.test(song.source || '') && isSpotifyCatalogUri(song.trackId)
    ? spotifyId(song.trackId!) : null
}

// Exact Spotify/ISRC evidence is ranked above spelling-based matching. Still
// reject explicit contradictory edition, title, artist or recording metadata.
// A missing optional field is not a contradictory field.
export function amllMatch(info:AmllInfo,input:DuetInput,requireMetadata=true):{rank:number;exact:boolean}|null {
  const song=input.song, artists=artistNames(song,input.recording,input.verifiedCredits)
  const ids=strings(info.get('spotifyId')).map(spotifyId).filter(id=>/^[A-Za-z0-9]{22}$/.test(id))
  const codes=strings(info.get('isrc')).map(isrc).filter(code=>/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(code))
  const currentId=amllSpotifyId(song) || ''
  const code=song.isrc ? isrc(song.isrc) : ''
  const exactId=!!currentId && ids.includes(currentId), exactCode=!!code && codes.includes(code)
  if ((code && codes.length && !exactCode) || (currentId && ids.length && !exactId && !exactCode)) return null
  const exact=exactId || exactCode
  const titles=strings(info.get('musicName')), albums=strings(info.get('album'))
  const title=titleOf(song.title)
  const titleCandidates=titles.filter(name=>titleOf(name)===title)
  if (titles.length && !titleCandidates.length) return null
  const matchingAlbum=!!song.album && albums.some(album=>compact(album)===compact(song.album))
  const editions=(titleCandidates.length ? titleCandidates : [song.title]).some(name=>
    (albums.length ? albums : [song.album]).some(album=>sameEdition(song,{artist:'',title:name,album})))
  if (!editions) return null
  const known=new Set([...artists.keys(),...namesOf(song),...labelNames(input.recording ? {...input.recording,artist:input.recording.artist || '',title:input.recording.title || ''} : {artist:'',title:''}).map(nameKey),
    ...labelNames({artist:'',title:'',artists:input.verifiedCredits}).map(nameKey)])
  const rowNames=strings(info.get('artists'))
  const rowKeys=new Set(rowNames.flatMap(name=>[nameKey(name),...artistCredits({artist:name,title:''}).map(nameKey)]).filter(Boolean))
  // Match aliases without requiring the same feature order or the same way of
  // joining credited artists. Keep loose metadata fallback stricter than IDs.
  const overlap=[...known].filter(name=>rowKeys.has(name)).length
  if (rowKeys.size && known.size && !overlap) return null
  if (!exact && requireMetadata) {
    if (!titleCandidates.length || !rowKeys.size || !overlap) return null
    const primary=artists.keys().next().value
    if (!matchingAlbum && (!primary || !rowKeys.has(primary))) return null
    // Different artist groups on title-only matches are not a recording.
    if (!matchingAlbum && ![...artists.keys()].every(id=>rowKeys.has(id)) &&
        !rowNames.every(name=>known.has(nameKey(name)) || artistCredits({artist:name,title:''}).every(n=>known.has(nameKey(n))))) return null
  }
  return {rank:exactId ? 0 : exactCode ? 1 : matchingAlbum ? 2 : 3,exact}
}

export function selectAmllCandidates(index:string,input:DuetInput):AmllCandidate[] {
  const files=new Map<string,AmllCandidate>()
  const lines=index.split('\n')
  for (let i=lines.length-1;i>=0;i--) {
    if (!lines[i] || lines[i].length>32768) continue
    try {
      const {metadata,rawLyricFile}=JSON.parse(lines[i])
      if (typeof rawLyricFile!=='string' || !rawFile.test(rawLyricFile) || !Array.isArray(metadata)) continue
      const info=new Map<string,string[]>(metadata)
      const match=amllMatch(info,input)
      if (!match) continue
      const existing=files.get(rawLyricFile)
      if (!existing || match.rank<existing.rank) files.set(rawLyricFile,{file:rawLyricFile,...match})
    } catch { /* malformed catalogue rows are not evidence */ }
  }
  return [...files.values()].sort((a,b)=>a.rank-b.rank).slice(0,3)
}
export function selectAmllFiles(index:string,input:DuetInput) {
  return selectAmllCandidates(index,input).map(candidate=>candidate.file)
}