// Track credits are search hints. They can identify a label, never a vocal turn.
export type Contributor = string | {
  name:string; aliases?:string[]
  role?:'primary'|'featured'|'vocalist'|'producer'|'remixer'|'composer'|'writer'|'instrumentalist'|'other'
}
export type Metadata = {
  artist:string; title:string; album?:string; artists?:Contributor[]; albumArtist?:string
  trackId?:string; isrc?:string; releaseKind?:string
}
export const folded = (s:string) => s.normalize('NFKD').toLowerCase().replace(/ё/g,'е')
  .replace(/\p{M}|['’]/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
export const compact = (s:string) => folded(s).replaceAll(' ','')
export const nameKey = (s:string) => {
  const id = compact(s)
  return id==='ледигага' || id==='лэдигага' ? 'ladygaga' : id
}
export const artistName = (s:string) => s.replace(/(?:\s*[-–—]\s*Topic|\s*vevo|\s+official(?:\s+channel)?)\s*$/i,'').trim()
export const guestTag = /(?:\s*[(\[]\s*(?:(?:feat(?:uring)?|ft|совм)\.\s*|(?:featuring|feat|ft|with|совм)\s+)([^\])]+)[\])])|(?:\s+(?:[-–—]\s+)?(?:feat(?:uring)?\.?|ft\.?|совм\.?)\s+(.+)$)/gi
export const collaborators = /[,;、&×]|\s+(?:feat(?:uring)?\.?|ft\.?|with|x|совм\.?)\s+|\s+(?:feat|ft|совм)\.(?=\S)/i
const excluded = /^(?:prod(?:uced)?\.?(?: by)?|producer|remix(?:ed)?(?: by)?|remixer|written by|composer|lyrics by|прод(?:юсер)?\.?|ремикс|музыка|автор)\s*[: .-]/i
const production = /\s*[(\[]\s*(?:prod(?:uced)?\.?|producer|remix(?:ed)? by|written by|composer|lyrics by|прод(?:юсер)?\.?|автор)\s*[: .-][^\])]+[\])]/gi
// A service's separate artist array takes precedence over all delimiter rules.
// For flat Windows strings preserve known and syntactically marked group names.
const groups = /^(?:simon & garfunkel|hall & oates|daryl hall & john oates|brooks & dunn|aly & aj|dan \+ shay|florence (?:&|\+) the machine|years & years|mumford & sons|of mice & men|earth,? wind & fire|guns n['’] roses|chase & status|above & beyond|axwell (?:&|λ) ingrosso|r&b|ben ?& ?ben|tegan & sara|king & prince|kool & the gang|marina & the diamonds|fitz & the tantrums|joan jett & the blackhearts|nick cave & the bad seeds|crosby, stills & nash|big & rich|iron & wine)$/i
export function splitArtists(value:string):string[] {
  const s=artistName(value).replace(production,'').trim()
  if (!s || excluded.test(s)) return []
  if (groups.test(s)) return [s]
  const parts=s.split(/\s*(?:;|、|×|\s(?:with|feat(?:uring)?\.?|ft\.?|совм\.?|x)\s)\s*/i)
  if (parts.length>1) return parts.flatMap(splitArtists)
  if (/[,]/.test(s)) return s.split(',').flatMap(splitArtists)
  return s.split(collaborators).map(n=>n.trim()).filter(n=>!!nameKey(n) && !excluded.test(n))
}
export function artistCredits(track:Metadata) {
  const names = new Map<string,string>()
  const blocked = new Set<string>()
  const add = (name:string) => {
    const id=nameKey(name)
    if (id && !blocked.has(id) && !names.has(id) && !excluded.test(name)) names.set(id,name.trim())
  }
  const priority=(a:Contributor)=>typeof a==='string' ? 1 : a.role==='primary' ? 0 : a.role==='featured' ? 2 : 1
  const contributors=[...track.artists || []].sort((a,b)=>priority(a)-priority(b))
  for (const artist of contributors) {
    if (typeof artist==='string') add(artist)
    else if (!artist.role || ['primary','featured','vocalist'].includes(artist.role)) add(artist.name)
    else for (const n of [artist.name,...artist.aliases || []]) blocked.add(nameKey(n))
  }
  if (!track.artists?.length) {
    const flat=artistName(track.artist).replace(guestTag,'')
    const album=track.albumArtist?.trim()
    // An album artist can corroborate an otherwise ambiguous group prefix.
    if (album && / & /.test(album) && flat.startsWith(album) &&
        ((album===track.album && flat===album) || /^\s*(?:[,;×&]|feat\.? |with )/i.test(flat.slice(album.length)))) {
      add(album)
      splitArtists(flat.slice(album.length).replace(/^\s*(?:[,;×&]|feat\.? |with )/i,'')).forEach(add)
    } else splitArtists(flat || album || '').forEach(add)
  }
  for (const field of [track.artist,track.title,track.album || '']) {
    for (const tag of field.matchAll(guestTag)) splitArtists(tag[1] || tag[2]).forEach(add)
  }
  return [...names.values()]
}

export function labelNames(track:Metadata) {
  const names=artistCredits(track)
  const ids=new Set(names.map(nameKey))
  return names.concat((track.artists || []).flatMap(a=>
    typeof a==='string' || !ids.has(nameKey(a.name)) ? [] : a.aliases || []))
}

export function edition(track:Pick<Metadata,'title'|'album'|'releaseKind'>) {
  if (track.releaseKind) return track.releaseKind
  const qualifier=/(?:^|[ ([-])(live|live at|concert|remix(?:es)?|mix|acoustic|unplugged|instrumental|karaoke|demo|sped up|speed up|slowed|nightcore|radio edit|extended|alternate|remaster(?:ed)?|cover|reprise|ремикс|акустика|концерт|ускоренная|замедленная|лайв)(?=$|[\s)\],.:!-])/iu
  const title=track.title.replace(guestTag,'').toLowerCase()
  const tag=title.match(qualifier)?.[1] || (track.album || '').toLowerCase().match(qualifier)?.[1]
  return tag?.replace(/remixes|ремикс/g,'remix').replace('remastered','remaster').replace('лайв','live') || ''
}
export function sameEdition(a:Metadata,b:Metadata) {
  if (a.isrc && b.isrc && compact(a.isrc)!==compact(b.isrc)) return false
  if (a.trackId && b.trackId && a.trackId!==b.trackId) return false
  const va=edition(a), vb=edition(b)
  if (va!==vb) return false
  // Different named mixes or concert albums can share the same base title.
  if (va && a.album && b.album && compact(a.album)!==compact(b.album)
    && edition({title:'',album:a.album}) && edition({title:'',album:b.album})) return false
  return true
}
