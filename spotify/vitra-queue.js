// Optional Spicetify extension. Only answer the paired VITRA process on this PC.
(() => {
  const keys = 'VITRA_PAIRING_KEYS'.split(':')
  if (keys.length !== 2) return

  function track(entry) {
    const meta = (entry?.contextTrack ?? entry)?.metadata
    if (!meta?.title) return null
    const image = [meta.image_small_url, meta.image_url, meta.image_large_url]
      .map(value => /^(?:spotify:image:|https:\/\/i\.scdn\.co\/image\/)([a-f0-9]{40})$/i.exec(value)?.[1])
      .find(Boolean)
    return {
      title: meta.title,
      artist: meta.artist_name || meta.album_artist_name || '',
      duration: Math.round(Number(meta.duration) / 1000) || 0,
      image,
    }
  }

  function connect() {
    const socket = new WebSocket('ws://127.0.0.1:47936')
    socket.onopen = () => socket.send(keys[0])
    socket.onclose = () => setTimeout(connect, 5000)
    socket.onmessage = ({ data }) => {
      if (data !== keys[1]) return socket.close()
      const queue = window.Spicetify?.Queue
      const current = track(queue?.track)
      const previous = queue?.prevTracks?.slice(-2).map(track) ?? []
      const next = queue?.nextTracks?.slice(0, 2).map(track) ?? []
      socket.send(JSON.stringify(current ? { current, previous, next } : null))
    }
  }
  connect()
})()
