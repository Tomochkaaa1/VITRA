type CoverMetadata = { title: string; artist: string; album: string; duration: number }
type CoverSample = { side: number; sample: Uint8ClampedArray }
type CatalogSample = CoverSample & { origin: 'iTunes' | 'Deezer' }

const comparable = (value: string) => value.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ')

// The alternate cover rule is deliberately stricter than normal search:
// no inferred album, partial artist, remaster normalization or missing duration.
export function exactCoverMatch(song: CoverMetadata, row: CoverMetadata) {
  return [song.title,song.artist,song.album,row.title,row.artist,row.album]
    .every(value => typeof value === 'string' && !!value.trim()) &&
    song.duration > 0 && row.duration > 0 && Math.abs(song.duration-row.duration) <= 3 &&
    comparable(song.title) === comparable(row.title) &&
    comparable(song.artist) === comparable(row.artist) &&
    comparable(song.album) === comparable(row.album)
}

export function sameArt(a: CoverSample, b: CoverSample) {
  let diff = 0
  for (let i = 0; i < a.sample.length; i++) {
    if (i % 4 !== 3) diff += Math.abs(a.sample[i] - b.sample[i])
  }
  return diff / (8 * 8 * 3) < 24
}

export function corroboratedCover(candidate: CatalogSample, previous: CatalogSample[]) {
  return candidate.side >= 600 && previous.some(other =>
    other.origin !== candidate.origin && other.side >= 600 && sameArt(other,candidate))
}

// Prefer an independently corroborated official cover over a Spotify promo
// frame, even when the frame has a higher pixel count.
export function preferHD(local: CoverSample | undefined, hd: CoverSample, corroborated: boolean) {
  return !local || corroborated || (hd.side >= local.side && sameArt(local,hd))
}

// A paired desktop queue is already authenticated and fresh in the native
// bridge. Still require the current item's metadata to agree with GSMTC.
export function verifiedSpotifyImage(media: {
  source: string; title: string; artist: string; duration: number; album?: string;
  queue?: { current?: { title: string; artist: string; duration?: number; image?: string; album?: string } } | null
} | null) {
  const item = media?.queue?.current
  if (!media || !/spotify/i.test(media.source) || !item || !item.image ||
      !/^[a-f0-9]{40}$/i.test(item.image) || !media.title.trim() || !media.artist.trim() ||
      !item.title.trim() || !item.artist.trim() ||
      comparable(media.title) !== comparable(item.title) ||
      comparable(media.artist) !== comparable(item.artist) ||
      (media.album?.trim() && item.album?.trim() && comparable(media.album) !== comparable(item.album)) ||
      !(media.duration > 0) || !(item.duration && Math.abs(media.duration-item.duration) <= 3)) return
  return item.image
}

// Conservative layout check for the observed square Spotify promo card: dark
// rails, a deep dark footer and an isolated near-white logo. It is not a
// general-purpose logo detector; a catalog must also match the internal art.
export function spotifyFrameCrop(sample: Uint8ClampedArray) {
  if (sample.length !== 32*32*4) return false
  let rails = 0, railsDark = 0, footer = 0, footerDark = 0, footerLight = 0
  for (let y=2; y<32; y++) for (let x=2; x<30; x++) {
    const i = (y*32+x)*4
    if (sample[i+3] < 220) continue
    const dark = Math.max(sample[i],sample[i+1],sample[i+2]) < 128 &&
      .2126*sample[i]+.7152*sample[i+1]+.0722*sample[i+2] < 72
    const light = Math.min(sample[i],sample[i+1],sample[i+2]) > 200
    if (y < 24 && (x < 3 || x >= 29)) { rails++; if (dark) railsDark++ }
    if (y >= 26 && y <= 30) { footer++; if (dark) footerDark++; if (light) footerLight++ }
  }
  return rails >= 40 && railsDark/rails >= .85 && footer >= 120 &&
    footerDark/footer >= .50 && footerLight/footer >= .05 && footerLight/footer < .45
}

export function matchesSpotifyFrame(local: CoverSample & { promoCrop?: Uint8ClampedArray }, candidate: CoverSample) {
  if (!local.promoCrop || candidate.side < 600 || sameArt(local,candidate)) return false
  let diff = 0
  for (let i=0; i<local.promoCrop.length; i++) {
    if (i%4 !== 3) diff += Math.abs(local.promoCrop[i]-candidate.sample[i])
  }
  return diff / (8*8*3) < 14
}
