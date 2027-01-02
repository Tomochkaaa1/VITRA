import type {Song} from './lyrics.ts'
import {artistCredits, compact, nameKey, sameEdition} from './vocalMetadata.ts'

export type SpotifyCatalogTrack = {
  title:string; artist:string; album?:string; duration?:number; trackId?:string
  artists?:string[]; isrc?:string; catalogVerified?:boolean
}
const uri=/^spotify:track:[A-Za-z0-9]{22}$/
export const isSpotifyCatalogUri=(value?:string)=>typeof value==='string' && uri.test(value)
const clean=(value:string)=>value.normalize('NFKC').trim().toLowerCase()
const validName=(value:unknown):value is string=>typeof value==='string' && value.trim().length>0 && value.length<=120 && !/[\p{Cc}]/u.test(value)

// Only the freshly matched current item can supply catalogue identity. The
// native bridge never marks a shifted/neighbor queue entry as current. Keep
// this object separate from the Windows clock, seek range and media controls.
export function trustedSpotifySong(media:Song,current?:SpotifyCatalogTrack):Song|null {
  if (!/spotify/i.test(media.source || '') || /\||^com\.spotify/i.test(media.source || '') || !current || !isSpotifyCatalogUri(current.trackId) ||
      !validName(current.title) || !validName(current.artist) || clean(current.title)!==clean(media.title) ||
      typeof current.duration!=='number' || !Number.isFinite(current.duration) || current.duration<1 || current.duration>7200) return null
  if (media.trackId && media.trackId!==current.trackId && `spotify:track:${media.trackId}`!==current.trackId) return null
  if (current.isrc && (!/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/i.test(current.isrc) ||
      (media.isrc && compact(media.isrc)!==compact(current.isrc)))) return null
  if (current.album!==undefined && !validName(current.album)) return null
  const albumMatch=!!media.album && !!current.album && clean(media.album)===clean(current.album)
  if (media.album && current.album && !albumMatch) return null
  if (!sameEdition({...media,trackId:undefined},{title:current.title,artist:current.artist,album:current.album || media.album})) return null
  if (current.artists!==undefined && (!Array.isArray(current.artists) || !current.artists.length || current.artists.length>16 ||
      !current.artists.every(validName))) return null
  const artists=current.artists ? [...new Map(current.artists.map(name=>[nameKey(name),name.trim()])).values()] : undefined
  const observed=artistCredits(media).map(nameKey), primary=nameKey(artistCredits({artist:current.artist,title:current.title})[0] || current.artist)
  const matched=artists ? new Set(artists.map(nameKey)) : new Set([primary])
  if (!observed.length || !matched.has(observed[0]) || (artists && !observed.every(name=>matched.has(name)))) return null
  // Windows can expose only a truncated seek/crossfade window. A substantial
  // discrepancy is acceptable only for the same album and a bounded range;
  // it is never used to change playback duration or retime the transcript.
  const delta=Math.abs(current.duration-(media.duration || current.duration))
  if (!media.duration && !albumMatch) return null
  if (delta>3 && (!albumMatch || current.duration<media.duration || delta>30 || delta>current.duration*.15)) return null
  return {title:media.title,artist:media.artist,album:current.album || media.album,source:media.source,duration:current.duration,
    trackId:current.trackId,isrc:current.isrc || media.isrc,albumArtist:media.albumArtist,artists:artists || media.artists,releaseKind:media.releaseKind}
}