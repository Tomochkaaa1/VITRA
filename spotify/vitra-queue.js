// Optional Spicetify extension. Only answer the paired VITRA process on this PC.
(() => {
  const keys = 'VITRA_PAIRING_KEYS'.split(':')
  if (keys.length !== 2) return

  const catalogUri = value => typeof value === 'string' && /^spotify:track:[A-Za-z0-9]{22}$/.test(value) ? value : undefined
  const artistUri = value => typeof value === 'string' && /^spotify:artist:[A-Za-z0-9]{22}$/.test(value)
  const clean = value => typeof value === 'string' && value.trim() && value.length <= 240 && !/[\p{Cc}\p{Cf}]/u.test(value) ? value.trim() : ''
  const key = value => clean(value).normalize('NFKC').toLowerCase()
  const seconds = value => {
    const ms = Number(value)
    return Number.isFinite(ms) && ms > 0 && ms < 604800000 ? ms / 1000 : 0
  }
  const context = entry => entry?.contextTrack ?? entry
  // Never infer a URI from a title, an artist or an adjacent queue entry.
  const uriOf = entry => {
    const item = context(entry)
    return catalogUri(item?.uri ?? item?.metadata?.entity_uri)
  }
  const playerItem = () => {
    const state = window.Spicetify?.Player?.data
    return state?.item ?? state?.track
  }
  const activeUri = () => catalogUri(context(playerItem())?.uri)
  function track(entry, full = false) {
    const meta = context(entry)?.metadata
    if (!meta?.title) return null
    const image = (full ? [meta.image_large_url, meta.image_url, meta.image_small_url] : [meta.image_small_url, meta.image_url, meta.image_large_url])
      .map(value => /^(?:spotify:image:|https:\/\/i\.scdn\.co\/image\/)([a-f0-9]{40})$/i.exec(value)?.[1])
      .find(Boolean)
    return {
      title: meta.title,
      artist: meta.artist_name || meta.album_artist_name || '',
      duration: Math.round(Number(meta.duration) / 1000) || 0,
      ...(full && (meta.album_title || meta.album_name) ? {album:meta.album_title || meta.album_name} : {}),
      image,
    }
  }

  function sameArtists(primary, artists) {
    const expected=key(primary)
    return !!expected && (key(artists[0])===expected ||
      [artists.join(', '),artists.join(' & '),artists.join('; ')].some(text=>key(text)===expected))
  }
  // Structured fields only. Flat names may contain punctuation belonging to a band.
  // We do not infer a complete artist list from a single artist_name.
  function structuredLocalArtists(entry, primary) {
    const item=context(entry)
    if (Array.isArray(item?.artists) && item.artists.length>1 && item.artists.length<=16 &&
        item.artists.every(a=>clean(a?.name) && artistUri(a?.uri))) {
      const artists=item.artists.map(a=>clean(a.name))
      return sameArtists(primary,artists) ? [...new Set(artists)] : undefined
    }
    const meta=item?.metadata
    if (!clean(meta?.artist_name) || !artistUri(meta?.artist_uri)) return
    const artists=[clean(meta.artist_name)]
    for (let n=1;n<16;n++) {
      const name=meta['artist_name:'+n], uri=meta['artist_uri:'+n]
      if (!name && !uri) break
      if (!clean(name) || !artistUri(uri)) return
      artists.push(clean(name))
    }
    const names=[...new Set(artists)]
    if (names.length>1 && sameArtists(primary,names)) return names
  }
  // Some Spotify playback spans are shorter than the recording itself. Only
  // accept that difference with corroborating album/current-track identity.
  function compatibleDuration(longer, shorter, sameAlbum) {
    const delta=longer-shorter
    return Math.abs(delta)<=3 || (sameAlbum && delta>0 && delta<=30 && delta<=longer*0.15)
  }
  function localCurrent(queue, current) {
    const entry=playerItem()
    const uri=activeUri()
    if (!uri || uriOf(queue?.track)!==uri || !clean(current?.title) || !clean(current?.artist)) return
    const item=context(entry), meta=item?.metadata
    if (meta?.title && key(meta.title)!==key(current.title)) return
    const album=clean(meta?.album_title || meta?.album_name)
    const sameAlbum=!!(album && current.album && key(album)===key(current.album))
    if (album && current.album && !sameAlbum) return
    const artists=structuredLocalArtists(entry,current.artist)
    if (meta?.artist_name && key(meta.artist_name)!==key(current.artist) && !artists) return
    // Prefer structured current/queue recording durations. The playback
    // accessor is a fallback only and must not overwrite exact metadata.
    const itemDuration=seconds(meta?.duration)
    const queueDuration=seconds(context(queue?.track)?.metadata?.duration)
    let duration=itemDuration || queueDuration
    if (itemDuration && queueDuration) {
      const larger=Math.max(itemDuration,queueDuration), smaller=Math.min(itemDuration,queueDuration)
      if (!compatibleDuration(larger,smaller,sameAlbum)) return
      duration=larger
    }
    if (!duration) {
      duration=seconds(window.Spicetify?.Player?.data?.duration)
      try { duration=duration || seconds(window.Spicetify?.Player?.getDuration?.()) } catch {}
    }
    if (!duration) return
    return {trackId:uri,duration,...(album && !current.album ? {album} : {}),...(artists ? {artists} : {})}
  }

  // At most one outstanding official catalog GET, only the present catalog URI,
  // with bounded cache and failure delay. Never read or transmit tokens ourselves.
  const cache=new Map()
  let pending=false, lastRequest=-Infinity
  const GOOD_TTL=30*60*1000, MISS_TTL=60*1000, MAX_WAIT=10000, MAX_ENTRIES=64
  function save(uri, result, ttl) {
    cache.delete(uri)
    cache.set(uri,{result,until:Date.now()+ttl})
    while (cache.size>MAX_ENTRIES) cache.delete(cache.keys().next().value)
  }
  function checkedCatalog(response, current, local) {
    const uri=local.trackId
    const id=uri.slice('spotify:track:'.length)
    if (response?.type!=='track' || response.is_local===true || response.uri!==uri || response.id!==id ||
        !clean(response.name) || key(response.name)!==key(current.title)) return
    const duration=typeof response.duration_ms==='number' ? seconds(response.duration_ms) : 0, album=clean(response.album?.name)
    const referenceAlbum=clean(current.album || local.album)
    const albumMatches=!!(referenceAlbum && key(album)===key(referenceAlbum))
    if (!duration || !compatibleDuration(duration,local.duration,albumMatches) || !album ||
        (current.album && key(album)!==key(current.album)) || (local.album && key(album)!==key(local.album))) return
    if (!Array.isArray(response.artists) || !response.artists.length || response.artists.length>16 ||
        response.artists.some(a=>!clean(a?.name))) return
    const artists=[...new Set(response.artists.map(a=>clean(a.name)))]
    if (!sameArtists(current.artist,artists)) return
    const code=clean(response.external_ids?.isrc).toUpperCase()
    const isrc=/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(code) ? code : undefined
    return {trackId:uri, title:clean(response.name), duration,album,artists,catalogVerified:true,
      ...(isrc ? {isrc} : {})}
  }
  function catalog(current, local) {
    const uri=local.trackId
    let entry=cache.get(uri)
    if (entry && entry.until<=Date.now()) {cache.delete(uri);entry=undefined}
    // Check cached identity and local metadata again at delivery time.
    const result=entry?.result
    if (result && result.trackId===uri && key(result.title)===key(current.title) &&
        compatibleDuration(result.duration,local.duration,!!((current.album || local.album) && key(current.album || local.album)===key(result.album))) && sameArtists(current.artist,result.artists) &&
        (!(current.album || local.album) || key(current.album || local.album)===key(result.album))) {
      const {title,...fields}=result
      return fields
    }
    const cosmos=window.Spicetify?.CosmosAsync
    if (entry || pending || !cosmos?.get || Date.now()-lastRequest<1000) return
    const started=Date.now()
    lastRequest=started
    pending=true
    save(uri,undefined,MISS_TTL)
    // Do not block the queue reply while waiting for the optional lookup.
    Promise.resolve().then(()=>{
      if (activeUri()!==uri) return
      return cosmos.get('https://api.spotify.com/v1/tracks/'+uri.slice('spotify:track:'.length))
    }).then(response=>{
      if (activeUri()!==uri || Date.now()-started>MAX_WAIT) return
      const result=checkedCatalog(response,current,local)
      if (result) save(uri,result,GOOD_TTL)
    }).catch(()=>{}).finally(()=>{pending=false})
  }

  function connect() {
    const socket = new WebSocket('ws://127.0.0.1:47936')
    socket.onopen = () => socket.send(keys[0])
    socket.onclose = () => setTimeout(connect, 5000)
    socket.onmessage = ({ data }) => {
      if (data !== keys[1]) return socket.close()
      const queue = window.Spicetify?.Queue
      const current = track(queue?.track,true)
      if (current) {
        const local=localCurrent(queue,current)
        if (local) Object.assign(current,local,catalog(current,local))
      }
      const previous = queue?.prevTracks?.slice(-8).map(entry=>track(entry)) ?? []
      const next = queue?.nextTracks?.slice(0, 8).map(entry=>track(entry)) ?? []
      socket.send(JSON.stringify(current ? { current, previous, next } : null))
    }
  }
  connect()
})()
