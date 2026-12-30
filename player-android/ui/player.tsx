import { useEffect, useInsertionEffect } from 'react'
import { StaticGlass } from '../../src/components/liquid-glass/glass-layer'
import { createRoot } from 'react-dom/client'
import { Player } from '../../src/Music'
import { connect, useConfig, type Config } from '../../src/model'
import { android, invoke } from '../../src/playerPlatform'
import '@fontsource-variable/manrope/index.css'
import '../../src/styles.css'
import '../../src/music.css'
import '../../src/liquid-glass.css'
import './phone.css'

// On low-core devices the desktop shader can block WebView's first frame.
// Retain the CSS blur, highlights and SVG lenses with no WebGL scene capture.
const lowCore = navigator.hardwareConcurrency <= 4

function App({start}: {start: Config}) {
  const state = useConfig(start)
  const reduced = !!state.config.music.reducedMotion
  useInsertionEffect(() => {
    const root = document.documentElement
    root.toggleAttribute('data-reduced-motion', reduced)
    if (lowCore || reduced) root.dataset.glassRenderer = 'css'
    else delete root.dataset.glassRenderer
  }, [reduced])
  const {panel,transparency,blur,glass,font} = state.config.music
  useEffect(() => {
    const timer = setTimeout(() => {
      void invoke('widget_style',{panel,transparency,blur,glass,font}).catch(() => {})
    },120)
    return () => clearTimeout(timer)
  },[panel,transparency,blur,glass,font])
  return <StaticGlass.Provider value={reduced}>
    <Player {...state} dismiss={() => window.close()}/>
  </StaticGlass.Provider>
}

// Android's Back gesture unwinds the visible layer before leaving the player.
window.addEventListener('vitra-back', () => {
  const dialog = document.querySelector<HTMLDialogElement>('dialog[open]')
  if (dialog) {
    if (dialog.dispatchEvent(new Event('cancel',{cancelable:true}))) dialog.close()
    return
  }
  const back = document.querySelector<HTMLButtonElement>('.intro-back')
  if (back) { back.click(); return }
  document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',cancelable:true,bubbles:true}))
})

const root = document.getElementById('root')!
if (!android) root.textContent = 'Откройте плеер в приложении VITRA.'
else connect().then(start => createRoot(root).render(<App start={start}/>))
  .catch(() => { root.textContent = 'Не удалось прочитать настройки плеера.' })
