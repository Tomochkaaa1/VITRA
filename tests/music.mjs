// Run after npm run build. All requests are intercepted. No real media keys or network.
import assert from 'node:assert/strict'
import { liquidDefaults } from '../src/morphGeometry.ts'
import { chromium } from 'playwright-core'
import path from 'node:path'
import fs from 'node:fs/promises'
const origin = 'http://tauri.localhost'
const png = await fs.readFile('public/vitra.svg','utf-8')
const executable = process.env.VITRA_CHROME_EXECUTABLE
const launch = args => chromium.launch({...executable ? {executablePath:executable} : {channel:'chrome'}, args})
const browser = await launch(['--disable-webgl'])
const errors = [], requests=[], manualRequests=[]
const artRequests = []
const artSvg = (size,color) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="100%" height="100%" fill="${color}"/></svg>`
let artColor='#893051'
let deezerColor='#ffffff', appleUnavailable=false, catalogDuration=108
let appleImageDelay=0, spotifyUnavailable=false, deezerWrongColor=''
const record = {trackName:'На краю лета',artistName:'VITRA',albumName:'Вода',id:111,duration:96,hasWordSync:true,hasSyncedLyrics:true}
const tracks = [record,{...record,id:112,albumName:'Летняя версия',duration:99,hasWordSync:false},
  {...record,id:113,albumName:'Вечер',duration:114,hasWordSync:false,hasSyncedLyrics:false,hasPlainLyrics:true}]
const yaml = [
  "version: '1.0'",'lines:','- text: Тест первой строки','  start_ms: 0',
  '- text: Синий свет','  start_ms: 25100','  end_ms: 29000','  words:',
  "  - text: 'Синий '",'    start_ms: 25100','  - text: свет','    start_ms: 27500',
  '- text: Следующая строка','  start_ms: 31000',
].join('\n')
const csp = JSON.parse(await fs.readFile('src-tauri/tauri.conf.json','utf8')).app.security.csp
async function surface(hash, width, height, live = true, priority = 'lines', idle = false, firstRun = false, driver = browser) {
  const page = await driver.newPage({viewport:{width,height}, reducedMotion:'reduce', hasTouch:true})
  page.setDefaultTimeout(executable ? 20000 : 7500)
  page.on('pageerror', err => errors.push(String(err)))
  page.on('console',m=>{ if(m.type()==='error')errors.push(m.text().slice(0,160)) })
  await page.route('**/*', async route => {
    const target = new URL(route.request().url())
    if (target.origin === origin) {
      const file = target.pathname === '/' ? 'index.html' : target.pathname.slice(1)
      return route.fulfill({ path:path.resolve('dist', file), headers:{'Content-Security-Policy':csp} })
    }
    const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Lrclib-Client'}
    if (target.origin === 'https://i.scdn.co') {
      artRequests.push(target)
      if(spotifyUnavailable) return route.fulfill({headers,contentType:'application/json',body:'{}'})
      return route.fulfill({headers,contentType:'image/svg+xml',body:artSvg(target.pathname.endsWith('eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee') ? 1200 : 64,artColor)})
    }
    if (target.origin === 'https://itunes.apple.com') {
      artRequests.push(target)
      if (appleUnavailable) return route.fulfill({headers,json:{results:[]}})
      const release={artistName:'VITRA',trackName:'На краю лета',collectionName:'Вода',trackTimeMillis:catalogDuration*1000,
        artworkUrl100:'https://is1-ssl.mzstatic.com/image/thumb/album/100x100bb.jpg'}
      return route.fulfill({headers,json:{results:[
        {...release,collectionName:'Не тот альбом',artworkUrl100:release.artworkUrl100.replace('album','wrong')}, release
      ]}})
    }
    if (target.origin === 'https://is1-ssl.mzstatic.com') {
      artRequests.push(target)
      const body=artSvg(1200,artColor)
      if(appleImageDelay) await new Promise(resolve=>setTimeout(resolve,appleImageDelay))
      return route.fulfill({headers,contentType:'image/svg+xml',body}).catch(()=>{})
    }
    if (target.origin === 'https://cdn-images.dzcdn.net') {
      artRequests.push(target)
      return route.fulfill({headers,contentType:'image/svg+xml',body:artSvg(1200,target.pathname.includes('/'+'c'.repeat(32)+'/') && deezerWrongColor ? deezerWrongColor : deezerColor)})
    }
    if (target.origin === 'https://api.lyrics.ovh') {
      manualRequests.push(target)
      return route.fulfill({headers,json:{lyrics:'Простой текст песни\nСтрока без метки'}})
    }
    if (target.origin === 'https://lrclib.net') {
      if (target.searchParams.get('track_name')==='Пусто') return route.fulfill({headers,json:[]})
      if (target.pathname==='/api/get/111') {
        manualRequests.push(target)
        return route.fulfill({headers,json:{...record,lyricsfile:yaml,syncedLyrics:'[00:25.10]Синий свет'}})
      }
      if (target.searchParams.has('q')) {
        manualRequests.push(target)
        const q=target.searchParams.get('q')
        if (q==='Медленно') await new Promise(resolve=>setTimeout(resolve,1300))
        return route.fulfill({headers,json:q==='Пусто' ? [] : tracks})
      }
      requests.push(target.searchParams)
      return route.fulfill({ headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Lrclib-Client'},
        json:[{trackName:'На краю лета',artistName:'VITRA',duration:96,
          syncedLyrics:'[00:00.00]Первая строка\n[00:11.00]Вторая строка\n[00:24.50]Третья строка\n[00:32.00]Четвёртая строка\n[00:47.10]Пятая строка\n[01:12.40]Шестая строка'}] })
    }
    return route.abort()
  })
  if (live) await page.addInitScript(({hash,png,priority,idle,firstRun})=>{
    window.isTauri = true
    window.calls=[]
    window.mbCalls=[]
    window.volume={level:68, muted:false}
    window.sample = {source:'Spotify.exe',title:'На краю лета',artist:'VITRA',album:'Вода',duration:96,position:26,
      playing:false,rate:1,shuffle:false,repeat:0,can:{toggle:true,seek:true,next:true,previous:true,repeat:true,shuffle:true}}
    window.track = idle ? null : structuredClone(window.sample)
    window.__TAURI_EVENT_PLUGIN_INTERNALS__={unregisterListener:()=>{}}
    const callbacks=[], listeners={}
    window.patch=payload=>callbacks[listeners.patch]({payload})
    window.refreshWallpaper=()=>callbacks[listeners['wallpaper-changed']]({payload:null})
    window.__TAURI_INTERNALS__={ metadata:{currentWindow:{label:hash},currentWebview:{label:hash}}, transformCallback:fn=>callbacks.push(fn)-1,
      invoke: async (method,args) => {
        if(method==='plugin:event|listen')return listeners[args.event]=args.handler
        if(method==='load'){
          args.defaults.music.lyricsPriority=localStorage.getItem('mockPriority') || priority
          args.defaults.music.lyricsTranslation=localStorage.getItem('mockTranslation') || args.defaults.music.lyricsTranslation
          args.defaults.music.streamingService=localStorage.getItem('mockService')
          if (!firstRun) args.defaults.music.onboarding='done'
          else Object.assign(args.defaults.music,JSON.parse(localStorage.getItem('mockMusic') || '{}'))
          return args.defaults
        }
        if(firstRun && method==='change' && args.id==='music')localStorage.setItem('mockMusic',
          JSON.stringify({...JSON.parse(localStorage.getItem('mockMusic') || '{}'),...args.changes}))
        if(method==='change' && args.changes.lyricsPriority)localStorage.setItem('mockPriority',args.changes.lyricsPriority)
        if(method==='change' && args.changes.lyricsTranslation)localStorage.setItem('mockTranslation',args.changes.lyricsTranslation)
        if(method==='change' && args.changes.streamingService)localStorage.setItem('mockService',args.changes.streamingService)
        if(method==='open_streaming_service' && window.launchError)throw Error('Service unavailable')
        if(method==='media_state'){
          if (window.accessDenied) throw Error('Access denied')
          window.readQueue=!!args.queue
          return structuredClone(window.track)
        }
        if(method==='media_volume'){
          if(args.source!==window.track.source)throw Error('wrong source')
          if(args.target){
            window.calls.push({method,args})
            if(window.holdWrite){
              window.holdWrite=false
              await new Promise(resolve=>{window.releaseWrite=resolve})
            }
            window.volume=args.target
          }
          return window.volume
        }
        if(method==='media_art')return window.arts?.shift() || window.art || new ArrayBuffer(0)
        if(method==='deezer_covers'){
          window.calls.push({method,args})
          const {artist,title,album,duration}=window.track
          if(window.noDeezer) return []
          if(window.deezerRows) return window.deezerRows
          return [{artist,title,album:'Другой альбом',duration,hash:'c'.repeat(32)},
            {artist,title,album,duration,hash:'a'.repeat(32)}]
        }
        if(method==='musicbrainz_recordings'||method==='musicbrainz_recording'){
          window.mbCalls.push({method,args})
          const reply=structuredClone(method==='musicbrainz_recordings'?(window.mbSearch??{recordings:[]}):(window.mbLookup??{}))
          if(window.mbHold)await new Promise(resolve=>{window.mbRelease=resolve})
          if(window.mbFailure)throw Error('503')
          return reply
        }
        if(method==='read_note')return ''
        if(method==='memory'||method==='network')return {used:4,total:8,up:1,down:2}
        if(method==='wallpaper'){
          if(!['music','notes','clock','memory','network'].includes(hash))return new TextEncoder().encode(png).buffer
          const wall=new OffscreenCanvas(innerWidth,innerHeight)
          const ctx=wall.getContext('2d')
          for(let x=0;x<innerWidth;x+=12){
            ctx.fillStyle=x%24?'#e7ebf0':'#172333'
            ctx.fillRect(x,0,12,innerHeight)
          }
          return (await wall.convertToBlob()).arrayBuffer()
        }
        if(method==='media_action'){
          if(args.action==='toggle')window.track.playing=!window.track.playing
          if(args.action==='seek')window.track.position=args.at
          if (window.advance && ['previous','next'].includes(args.action)) window.advance(args)
        }
        window.calls.push({method,args})
      }}
  },{hash,png,priority,idle,firstRun})
  await page.goto(origin+'/#'+hash)
  return page
}
const btn=(page,name)=>page.getByRole('button',{name,exact:true})
const family=(page,selector)=>page.locator(selector).first().evaluate(el=>getComputedStyle(el).fontFamily)
const rubik='Rubik, "Segoe UI", sans-serif'
const georgia='Georgia, '+rubik
async function changeFont(page,font){
  await page.evaluate(font=>window.patch({id:'music',changes:{font}}),font)
  await page.waitForFunction(font=>getComputedStyle(document.querySelector('.mini-player,.player-tools')).fontFamily.startsWith(font),font)
}
const calls=(page,method)=>page.evaluate(method=>window.calls.filter(v=>v.method===method).map(v=>v.args),method)
const setTrack=(page,patch)=>page.evaluate(patch=>{
  window.track=patch && {...window.sample,...patch}
  window.dispatchEvent(new Event('focus'))
},patch)

// A blur, a broken feImage or a uniform displacement can all pass a CSS
// property check. Compare actual pixels over a fixed pattern instead.
async function checkGlass(page) {
  const pane=page.locator('.service-picker')
  const style=await page.addStyleTag({content:`
    .music-stage {background:repeating-linear-gradient(45deg,#000 0 18px,#fff 18px 26px)!important}
    .service-picker::backdrop {backdrop-filter:none;background:transparent}
    .service-picker {--liquid-frost:1px!important;background:transparent!important}
    .idle-player,.service-picker>div {visibility:hidden!important}
  `})
  const clip=await pane.boundingBox()
  await page.waitForFunction(()=>document.querySelector('.service-picker feImage')?.hasAttribute('href'))
  const bent=await page.screenshot({clip})
  const plain=await page.addStyleTag({content:'.service-picker {--liquid-bend:initial!important}'})
  const flat=await page.screenshot({clip})
  await plain.evaluate(el=>el.remove())
  await style.evaluate(el=>el.remove())
  const delta=await page.evaluate(async images=>{
    const canvas=document.createElement('canvas')
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    async function read(data) {
      const img=new Image()
      img.src='data:image/png;base64,'+data
      await img.decode()
      canvas.width=img.width
      canvas.height=img.height
      ctx.drawImage(img,0,0)
      return ctx.getImageData(0,0,img.width,img.height).data
    }
    const a=await read(images[0]),b=await read(images[1])
    const {width:w,height:h}=canvas
    let rim=0,center=0
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const edge=Math.min(x,y,w-1-x,h-1-y)
      const i=4*(y*w+x)
      if(Math.abs(a[i]-b[i])<24)continue
      if(edge<24)rim++
      if(edge>40)center++
    }
    return {rim,center}
  },[bent,flat].map(data=>data.toString('base64')))
  assert(delta.rim>1000 && delta.center<100,JSON.stringify(delta))
  assert.equal(await pane.locator('.service-option .liquid-optics').count(),0)
  await page.emulateMedia({contrast:'more'})
  assert.equal(await pane.evaluate(el=>getComputedStyle(el).backdropFilter),'none')
  await page.emulateMedia({contrast:'no-preference'})
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('.service-picker')).backdropFilter.includes('url('))
  assert.deepEqual(await pane.boundingBox(),clip)
  // Cursor movement must only change the reflection, not invalidate the SVG.
  await page.emulateMedia({reducedMotion:'no-preference'})
  const optics=pane.locator(':scope > .liquid-optics')
  const previous=await optics.getAttribute('style')
  await pane.dispatchEvent('pointermove',{pointerType:'mouse',clientX:clip.x+90,clientY:clip.y+60})
  await page.waitForFunction(()=>document.querySelector('.service-picker .liquid-reflection')?.style.transform)
  assert.equal(await optics.getAttribute('style'),previous)
  await page.emulateMedia({reducedMotion:'reduce'})
  console.log('PASS real edge refraction, undistorted centre and high contrast without WebGL')
}

async function checkMorph(driver, gpu) {
  const p = await surface('player',1040,700,true,'lines',false,false,driver)
  const key = btn(p,'Настройки плеера'), list = btn(p,'Плейлист')
  const wait = () => p.locator('.liquid-morph').first().waitFor({state:'detached'})
  await key.click()
  assert.equal(await p.locator('.liquid-morph').count(),0)
  await p.keyboard.press('Escape')
  await p.emulateMedia({reducedMotion:'no-preference'})
  for (const [trigger,selector] of [[key,'.text-menu'],[list,'.queue-shell']]) {
    const pane = p.locator(selector)
    const frames = await trigger.evaluate(async (button,gpu)=>{
      const start = performance.now()
      button.click()
      await new Promise(resolve=>requestAnimationFrame(resolve))
      const layer = document.querySelector('.liquid-morph')
      if (!layer?.querySelector(gpu ? 'canvas' : 'i')) throw Error('Missing liquid surface')
      const times = []
      while (layer.isConnected && performance.now()-start<3000) {
        await new Promise(resolve=>requestAnimationFrame(resolve))
        times.push(performance.now()-start)
      }
      return times
    },gpu)
    assert(frames.length>1 && frames.at(-1)>=liquidDefaults.duration && frames.at(-1)<3000)
    console.log(gpu?'WebGL2':'CSS',selector,frames.length,'frames in',Math.round(frames.at(-1)),'ms')
    assert.equal(await pane.locator('.liquid-morph').count(),0)
    await trigger.evaluate(async button=>{
      for (let i=0;i<4;i++) {
        button.click()
        await new Promise(resolve=>setTimeout(resolve,55))
      }
    })
    await wait()
    assert.equal(await trigger.getAttribute('aria-expanded'),'true')
    const closing = performance.now()
    await p.keyboard.press('Escape')
    await wait()
    assert(performance.now()-closing>=liquidDefaults.closingDuration)
    assert.equal(await trigger.getAttribute('aria-expanded'),'false')
    assert(await trigger.evaluate(b=>b===document.activeElement))
  }
  await key.hover()
  await p.mouse.down()
  const duet = btn(p,'Duet Mode')
  await duet.hover()
  assert.equal(await duet.getAttribute('data-morph-hot'),'')
  await p.mouse.up()
  await btn(p,'Назад к настройкам').waitFor()
  await btn(p,'Закрыть меню').click()
  await wait()
  await key.hover()
  await p.mouse.down()
  await duet.waitFor()
  await p.mouse.move(8,340)
  await p.mouse.up()
  await p.locator('.text-menu').waitFor({state:'detached'})
  await p.setViewportSize({width:320,height:480})
  await key.tap()
  await wait()
  const box = await p.locator('.text-menu').boundingBox()
  assert(box.x>=0 && box.y>=0 && box.x+box.width<=320 && box.y+box.height<=480)
  await p.locator('.choose-service').tap()
  await p.locator('dialog .liquid-morph').waitFor({state:'attached'})
  await wait()
  await btn(p,'Яндекс Музыка').tap()
  await p.locator('dialog').waitFor({state:'detached'})
  assert.equal(await p.evaluate(()=>localStorage.mockService),'yandex')
  assert.equal((await calls(p,'media_action')).length,0)
  await p.close()
  console.log('PASS liquid panels, reversal, gesture select/cancel, keyboard, small screen and source')
}

// The recording showed a fully painted volume fill and a full-width header
// before/after their glass face. Sample computed styles every animation frame;
// inline opacity alone misses the browser's competing CSS transition.
async function checkMorphFlash(driver=browser) {
  const page=await surface('player',1280,800,true,'lines',false,false,driver)
  if(driver!==browser) page.setDefaultTimeout(25000)
  const volume=btn(page,'Регулятор громкости'), queue=btn(page,'Плейлист')
  const slider=page.locator('.volume-pop .volume-slider')
  const range=slider.locator('input')
  const shell=page.locator('.queue-shell')
  await page.locator('.vol-simple input:enabled').waitFor()
  await page.evaluate(()=>window.patch({id:'music',changes:{volumeStyle:'compact'}}))
  await volume.waitFor()
  await page.emulateMedia({reducedMotion:'no-preference'})

  // Keep the frame sampler independent of Playwright pointer timing.
  async function sample(action) {
    await page.evaluate(()=>{
      window.morphTrace=[]
      const read=()=>{
        const records=window.morphTrace
        const pane=document.querySelector('.volume-pop'), slider=pane?.querySelector('.volume-slider')
        const shell=document.querySelector('.queue-shell'), header=shell?.querySelector(':scope > button')
        if(slider) {
          const css=getComputedStyle(slider)
          records.push({kind:'volume',phase:pane.dataset.morphing||'',opacity:Number(css.opacity),
            renderer:pane.querySelector('.liquid-morph canvas')?'webgl':pane.querySelector('.liquid-morph i')?'css':'none',
            expanded:document.querySelector('.volume-button')?.getAttribute('aria-expanded')==='true',
            inline:slider.style.opacity,transition:css.transitionDuration,
            mode:pane.querySelector('input')?.getAttribute('aria-orientation')})
        }
        if(header) {
          const css=getComputedStyle(header)
          records.push({kind:'queue',phase:shell.dataset.morphing||'',bg:css.backgroundColor,
            expanded:header.getAttribute('aria-expanded')==='true',
            image:css.backgroundImage,width:header.getBoundingClientRect().width,hover:header.matches(':hover')})
        }
        window.morphTraceFrame=requestAnimationFrame(read)
      }
      window.morphTraceFrame=requestAnimationFrame(read)
    })
    try {
      await action()
      await page.waitForTimeout(80)
      return await page.evaluate(()=>window.morphTrace)
    } finally { await page.evaluate(()=>cancelAnimationFrame(window.morphTraceFrame)) }
  }
  async function finish(selector,open) {
    await page.waitForFunction(({selector,open})=>{
      const pane=document.querySelector(selector)
      return open ? !!pane && !pane.hasAttribute('data-morphing')
        : selector==='.queue-shell' ? !!pane && !pane.hasAttribute('data-morphing') && pane.clientWidth===44 : !pane
    },{selector,open})
  }
  function volumeFrames(trace) {
    const phases=trace.filter(f=>f.kind==='volume'&&f.phase)
    const liquid=phases.filter(f=>f.phase==='liquid')
    assert(liquid.length>0,'must sample liquid frames')
    if(driver!==browser) assert(liquid.some(f=>f.renderer==='webgl'),'must exercise live WebGL renderer')
    assert(trace.filter(f=>f.kind==='volume'&&!f.expanded&&!f.phase).every(f=>f.opacity<=.01),'closing slider flashes after mask removal')
    assert(phases.some(f=>f.phase==='settling'),'must sample settling frames')
    assert(liquid.every(f=>f.opacity<=.01),JSON.stringify(liquid.filter(f=>f.opacity>.01).slice(0,8)))
    assert(phases.every(f=>f.transition.split(',').every(t=>parseFloat(t)===0)),
      'slider must not have a competing opacity transition during morph')
  }
  function queueFrames(trace) {
    const phases=trace.filter(f=>f.kind==='queue'&&f.phase&&f.width>44)
    assert(phases.some(f=>f.phase==='liquid'),'must sample wide liquid header')
    assert(phases.some(f=>f.phase==='settling'),'must sample wide settling header')
    assert(phases.some(f=>f.hover),'must sample hovered header during morph')
    assert(trace.filter(f=>f.kind==='queue'&&!f.expanded&&!f.phase&&f.width>44).every(f=>f.bg==='rgba(0, 0, 0, 0)'&&f.image==='none'),'wide closing header flashes after mask removal')
    assert(phases.every(f=>f.bg==='rgba(0, 0, 0, 0)'&&f.image==='none'),
      JSON.stringify(phases.filter(f=>f.bg!=='rgba(0, 0, 0, 0)'||f.image!=='none').slice(0,8)))
  }

  let trace=await sample(async()=>{
    await volume.click()
    await finish('.volume-pop',true)
  })
  volumeFrames(trace)
  assert(trace.some(f=>f.kind==='volume'&&f.phase==='settling'&&f.opacity>.01),'slider never fades in after handoff')
  assert(Number(await slider.evaluate(el=>getComputedStyle(el).opacity))>.99)
  assert.equal(await range.getAttribute('aria-orientation'),'vertical')
  trace=await sample(async()=>{
    await volume.click()
    await finish('.volume-pop',false)
  })
  volumeFrames(trace)

  // Rapid pointer reversals must not reveal the slider in the contracted face.
  trace=await sample(async()=>{
    for(let i=0;i<3;i++){await volume.click();await page.waitForTimeout(95)}
    await finish('.volume-pop',true)
  })
  volumeFrames(trace)
  assert.equal(await volume.getAttribute('aria-expanded'),'true')
  await page.keyboard.press('Escape')
  await finish('.volume-pop',false)
  assert(await volume.evaluate(b=>b===document.activeElement))

  const position={x:22,y:22}
  const hoverBackground=()=>queue.evaluate(el=>getComputedStyle(el).backgroundColor)
  await queue.hover({position})
  trace=await sample(async()=>{
    await queue.click({position})
    await finish('.queue-shell',true)
  })
  queueFrames(trace)
  await page.waitForTimeout(200)
  assert.notEqual(await hoverBackground(),'rgba(0, 0, 0, 0)','normal expanded hover restored')
  trace=await sample(async()=>{
    await queue.click({position})
    await finish('.queue-shell',false)
  })
  queueFrames(trace)
  await queue.hover({position})
  await page.waitForTimeout(200)
  assert.equal(await shell.evaluate(el=>el.clientWidth),44)
  assert.notEqual(await hoverBackground(),'rgba(0, 0, 0, 0)','normal resting hover restored')
  trace=await sample(async()=>{
    for(let i=0;i<3;i++){await queue.click({position});await page.waitForTimeout(95)}
    await finish('.queue-shell',true)
  })
  queueFrames(trace)
  await page.keyboard.press('Escape')
  await finish('.queue-shell',false)
  assert(await queue.evaluate(b=>b===document.activeElement))

  // Reduced motion still opens immediately, and keyboard volume/close work.
  await page.emulateMedia({reducedMotion:'reduce'})
  await volume.press('Enter')
  await range.waitFor()
  assert.equal(await page.locator('.volume-pop[data-morphing]').count(),0)
  assert(Number(await slider.evaluate(el=>getComputedStyle(el).opacity))>.99)
  await range.press('ArrowUp')
  await page.waitForFunction(()=>window.volume.level>68)
  await page.keyboard.press('Escape')
  await page.locator('.volume-pop').waitFor({state:'detached'})
  assert(await volume.evaluate(b=>b===document.activeElement))
  await queue.press('Enter')
  assert.equal(await page.locator('.queue-shell[data-morphing]').count(),0)
  await page.keyboard.press('Escape')
  assert.equal(await shell.evaluate(el=>el.clientWidth),44)
  assert(await queue.evaluate(b=>b===document.activeElement))
  await page.close()
  console.log('PASS computed liquid volume opacity, playlist hover opening/closing, quick reversals, reduced motion and keyboard')
}

// Every foreground control (including nested settings toggles and modal choices)
// must wait for the real glass handoff, not just for its own inline opacity.
async function checkSettingsMorphFlash(driver=browser) {
  const page=await surface('player',1280,800,true,'lines',false,false,driver)
  if(driver!==browser) page.setDefaultTimeout(25000)
  const key=btn(page,'Настройки плеера'), menu=page.locator('#player-settings')
  const dialog=page.locator('dialog[open]')
  await key.waitFor()
  await page.emulateMedia({reducedMotion:'no-preference'})
  async function finish(selector,open) {
    await page.waitForFunction(({selector,open})=>{
      const pane=document.querySelector(selector)
      return open ? !!pane&&!pane.hasAttribute('data-morphing') : !pane
    },{selector,open})
  }
  async function trace(action) {
    await page.evaluate(()=>{
      window.settingsMorphTrace=[]
      const read=()=>{
        for(const [kind,panel] of [['settings',document.querySelector('#player-settings')],['dialog',document.querySelector('dialog[open]')]]) {
          if(!panel) continue
          // The modal animates form/div children; the settings menu animates direct rows.
          const selector=kind==='settings'?':scope > *':':scope > :is(form,div) > *, :scope > :not(form,div)'
          const items=[...new Set(panel.querySelectorAll(selector))].filter(el=>!el.closest('.liquid-optics,.liquid-morph'))
          const controls=Array.from(panel.querySelectorAll('button,input,select,textarea,label,p,strong,h2,h3,[role=switch]'))
            .filter(el=>!el.closest('.liquid-optics,.liquid-morph')&&el.getBoundingClientRect().width>0)
          const opacity=el=>{
            let value=1
            for(let parent=el;parent;parent=parent.parentElement) {
              const css=getComputedStyle(parent)
              if(css.visibility==='hidden'||css.visibility==='collapse'||css.display==='none') return 0
              value*=Number(css.opacity)
              if(parent===panel)break
            }
            return value
          }
          window.settingsMorphTrace.push({kind,phase:panel.dataset.morphing||'',
            renderer:panel.querySelector('.liquid-morph canvas')?'webgl':panel.querySelector('.liquid-morph i')?'css':'none',
            expanded:kind==='settings'?document.querySelector('[aria-controls="player-settings"],.settings-anchor button[aria-expanded]')?.getAttribute('aria-expanded')==='true':panel.open,
            max:Math.max(0,...items.map(opacity),...controls.map(opacity)),
            count:controls.length,
            scrollbar:getComputedStyle(panel).scrollbarColor,scrollable:panel.scrollHeight>panel.clientHeight,
            lag:Math.max(0,...items.map(el=>el.style.opacity!==''?Math.max(0,Number(getComputedStyle(el).opacity)-Number(el.style.opacity)):0))})
        }
        window.settingsMorphFrame=requestAnimationFrame(read)
      }
      window.settingsMorphFrame=requestAnimationFrame(read)
    })
    try { await action(); await page.waitForTimeout(80); return await page.evaluate(()=>window.settingsMorphTrace) }
    finally { await page.evaluate(()=>cancelAnimationFrame(window.settingsMorphFrame)) }
  }
  function checkFrames(records,kind,closed=false) {
    const frames=records.filter(f=>f.kind===kind&&f.count>0)
    const liquid=frames.filter(f=>f.phase==='liquid')
    assert(liquid.length>0,kind+': must sample contracted liquid frames')
    if(driver!==browser) assert(liquid.some(f=>f.renderer==='webgl'),kind+': WebGL renderer required')
    assert(liquid.every(f=>f.max<=.01),kind+': premature foreground '+JSON.stringify(liquid.filter(f=>f.max>.01).slice(0,6)))
    const settling=frames.filter(f=>f.phase==='settling')
    assert(settling.length>0,kind+': must sample the handoff')
    assert(settling.some(f=>f.max>.01),kind+': content never fades in after handoff')
    assert(frames.filter(f=>f.phase).every(f=>f.lag<.05),kind+': computed opacity lags inline hide')
    if(kind==='settings') {
      const transparent=f=>f.scrollbar==='rgba(0, 0, 0, 0) rgba(0, 0, 0, 0)'||f.scrollbar==='transparent transparent'
      assert(liquid.some(f=>f.scrollable),'settings fixture needs an overflowing scrollbar')
      assert(liquid.every(transparent),'scrollbar paints before glass handoff')
      assert(settling.some(f=>!transparent(f)),'scrollbar never restores on live glass handoff')
    }
    if(closed&&kind==='settings')
      assert(frames.filter(f=>!f.expanded&&!f.phase).every(f=>f.max<=.01),'closing settings last-frame flash')
  }
  let frames=await trace(async()=>{ await key.click(); await finish('#player-settings',true) })
  checkFrames(frames,'settings')
  assert(frames.some(f=>f.kind==='settings'&&!f.phase&&f.max>.99),'settings not shown after settling')
  frames=await trace(async()=>{await key.click();await finish('#player-settings',false)})
  checkFrames(frames,'settings',true)
  frames=await trace(async()=>{
    for(let i=0;i<3;i++){await key.click();await page.waitForTimeout(95)}
    await finish('#player-settings',true)
  })
  checkFrames(frames,'settings',true)
  await page.keyboard.press('Escape')
  await finish('#player-settings',false)
  assert(await key.evaluate(b=>b===document.activeElement))

  // Hold-to-select gestures remain usable after the content is revealed.
  await key.hover()
  await page.mouse.down()
  await menu.waitFor()
  await finish('#player-settings',true)
  const duet=btn(page,'Duet Mode')
  await duet.hover()
  assert.equal(await duet.getAttribute('data-morph-hot'),'')
  await page.mouse.up()
  await btn(page,'Назад к настройкам').waitFor()
  await page.keyboard.press('Escape')
  await duet.waitFor()
  await page.keyboard.press('Escape')
  await finish('#player-settings',false)

  // Native service dialog shares the same morph. Opening it also reverses
  // the settings menu, which must keep its own close mask.
  await key.click()
  await finish('#player-settings',true)
  frames=await trace(async()=>{
    await menu.locator('.choose-service').click()
    await finish('dialog[open]',true)
    await finish('#player-settings',false)
  })
  checkFrames(frames,'dialog')
  assert(frames.some(f=>f.kind==='dialog'&&!f.phase&&f.max>.99),'dialog choices not shown after handoff')
  frames=await trace(async()=>{
    await btn(page,'Яндекс Музыка').click()
    await dialog.waitFor({state:'detached'})
  })
  // Closing may be an immediate native dialog removal, but no visible controls
  // are allowed while the closing glass is contracted if it remains mounted.
  assert(frames.filter(f=>f.kind==='dialog'&&f.phase==='liquid').every(f=>f.max<=.01),'closing modal foreground flash')
  assert.equal(await page.evaluate(()=>localStorage.mockService),'yandex')

  await page.emulateMedia({reducedMotion:'reduce'})
  await key.press('Enter')
  await menu.waitFor()
  assert.equal(await menu.locator('.liquid-morph').count(),0)
  assert(Number(await duet.evaluate(el=>getComputedStyle(el).opacity))>.99)
  await page.keyboard.press('Escape')
  await menu.waitFor({state:'detached'})
  assert(await key.evaluate(b=>b===document.activeElement))
  await page.close()
  console.log('PASS settings and service-modal content handoff, computed opacity, rapid reversal, gesture, keyboard and reduced motion')
}

async function checkPlaylist() {
  const p = await surface('player',1280,800)
  await btn(p,'Воспроизвести').waitFor()
  await setTrack(p,{playing:true})
  await btn(p,'Пауза').waitFor()
  await setTrack(p,{playing:false,position:58})
  await btn(p,'Воспроизвести').waitFor()
  await setTrack(p,null)
  await p.locator('.no-session').waitFor()
  await setTrack(p,{playing:true,title:'Маяк'})
  await btn(p,'Плейлист').waitFor()
  assert.equal(await p.evaluate(()=>window.readQueue),true)
  const sleeve = await p.locator('.sleeve').boundingBox()
  await btn(p,'Плейлист').click()
  const list = p.getByRole('region',{name:'Плейлист'})
  const rows = () => list.locator('li').evaluateAll(all=>all.map(li=>li.querySelector('strong')?.textContent ?? null))
  const current = title => list.locator('[aria-current=true]').getByText(title,{exact:true}).waitFor()
  await list.waitFor()
  await p.waitForFunction(()=>window.readQueue)
  assert.deepEqual(await rows(),['На краю лета','Маяк',null,null])
  assert.deepEqual(await p.locator('.sleeve').boundingBox(),sleeve)
  await setTrack(p,{playing:true,title:'Север'})
  await current('Север')
  assert.deepEqual(await rows(),['На краю лета','Маяк','Север',null,null])
  await btn(p,'Предыдущий трек').click()
  await setTrack(p,{playing:true,title:'Маяк'})
  await current('Маяк')
  assert.deepEqual(await rows(),['На краю лета','Маяк','Север',null])
  await setTrack(p,{playing:true,title:'Север'})
  await current('Север')
  assert.deepEqual(await rows(),['На краю лета','Маяк','Север',null,null])
  await setTrack(p,{playing:true,source:'firefox.exe'})
  await current('На краю лета')
  assert.deepEqual(await rows(),[null,'На краю лета',null,null])
  const song = title => ({title,artist:'VITRA',duration:198})
  const queue = {previous:['Полдень','Вечер','Ночь'].map(song), next:['Свет в окнах','Домой','Маяк'].map(song)}
  await setTrack(p,{playing:true,queue,history:[song('Другой трек')]})
  await list.getByText('Домой').waitFor()
  assert.deepEqual(await rows(),['Вечер','Ночь','На краю лета','Свет в окнах','Домой'])
  for (const [width,height] of [[1280,800],[800,360],[320,568],[390,844]]) {
    await p.setViewportSize({width,height})
    const box=await p.locator('.queue-shell').boundingBox()
    assert(box.x<width*.1 && box.x+box.width<=width && box.y+box.height<=height)
    if(width>760) assert(box.width>364 && box.width<=410 && box.height<350)
    assert(await list.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    if(process.env.VITRA_PREVIEWS)await p.screenshot({path:'.tools/0241-list-'+width+'.png'})
  }
  await p.keyboard.press('Escape')
  await list.waitFor({state:'detached'})
  assert(await btn(p,'Плейлист').evaluate(el=>el===document.activeElement))
  await p.emulateMedia({reducedMotion:'no-preference'})
  await btn(p,'Плейлист').press('Enter')
  await list.waitFor()
  await p.waitForFunction(()=>document.querySelector('.queue-shell').clientWidth>150)
  await btn(p,'Плейлист').press('Enter')
  await list.waitFor({state:'detached'})
  await p.waitForFunction(()=>document.querySelector('.queue-shell').clientWidth===44)
  await btn(p,'Плейлист').click()
  await list.waitFor()
  await p.waitForFunction(()=>document.querySelector('.queue-shell').clientWidth>150)
  await p.locator('.music-stage').click({position:{x:6,y:490}})
  await list.waitFor({state:'detached'})
  assert.equal((await calls(p,'plugin:window|close')).length,0)
  assert.deepEqual((await calls(p,'media_action')).map(call=>call.action),['previous'])
  await p.close()
  console.log('PASS playlist history, pause, empty poll, source change, Escape')
}

// A provider-supplied snapshot is real data; the Windows media session alone
// cannot tell us future tracks. Exercise ordinary playlist and changing wave
// snapshots without relying on or modifying any actual streaming account.
// Empty history is one inert invitation, not two pretend previous tracks.
// Track metadata can change while the queue lens is moving. Newly mounted
// history rows must obey the same content gate as rows captured at start.
async function checkChangingHistoryMorph() {
  const page=await surface('player',1280,800)
  await btn(page,'Воспроизвести').waitFor()
  const song=title=>({title,artist:'VITRA',duration:96})
  const state=(title,history=[])=>({source:'Spotify.exe',title,playing:true,
    queue:{current:song(title),previous:[],next:[song('Дальше 1'),song('Дальше 2')]},history,forward:[]})
  const first=state('Первая')
  const second=state('Вторая',[song('Первая')])
  const third=state('Третья',[song('Вторая'),song('Первая')])
  const key=btn(page,'Плейлист')
  const finish=()=>page.waitForFunction(()=>!document.querySelector('.queue-shell')?.hasAttribute('data-morphing'))
  await setTrack(page,first)
  await page.waitForFunction(()=>document.querySelector('.record-label strong')?.textContent==='Первая')
  await page.emulateMedia({reducedMotion:'no-preference'})
  async function trace(action) {
    await page.evaluate(()=>{
      window.queueHistoryTrace=[]
      const read=()=>{
        const shell=document.querySelector('.queue-shell')
        if(shell){
          const rows=Array.from(shell.querySelectorAll('.queue-content li')).map(li=>{
            const opacity=el=>{
              let value=1
              for(let p=el;p&&p!==shell;p=p.parentElement){
                const css=getComputedStyle(p)
                if(css.visibility==='hidden'||css.display==='none')return 0
                value*=Number(css.opacity)
              }
              return value
            }
            return {text:li.querySelector('strong,.queue-empty')?.textContent,max:opacity(li)}
          })
          window.queueHistoryTrace.push({phase:shell.dataset.morphing||'',rows})
        }
        window.queueHistoryFrame=requestAnimationFrame(read)
      }
      window.queueHistoryFrame=requestAnimationFrame(read)
    })
    try {await action();return await page.evaluate(()=>window.queueHistoryTrace)}
    finally {await page.evaluate(()=>cancelAnimationFrame(window.queueHistoryFrame))}
  }
  async function update(track,title){
    await setTrack(page,track)
    await page.waitForFunction(title=>document.querySelector('.record-label strong')?.textContent===title,title)
  }
  function assertSafe(records){
    const liquid=records.filter(f=>f.phase==='liquid')
    assert(liquid.some(f=>f.rows.some(r=>r.text==='Вторая')),'need zero-to-one update during liquid phase')
    assert(liquid.some(f=>f.rows.some(r=>r.text==='Третья')),'need one-to-two update during liquid phase')
    const visible=liquid.flatMap(f=>f.rows.filter(r=>r.max>.01))
    assert.equal(visible.length,0,'dynamic history row escaped foreground gate: '+JSON.stringify(visible.slice(0,8)))
  }
  let records=await trace(async()=>{
    await key.click()
    await page.locator('.queue-shell[data-morphing=liquid]').waitFor()
    await update(second,'Вторая')
    await update(third,'Третья')
    await finish()
  })
  assertSafe(records)
  assert(records.some(f=>f.phase==='settling'&&f.rows.some(r=>r.max>.01)),'rows should begin revealing after glass handoff')
  const settled=await page.locator('.queue-content li').evaluateAll(rows=>rows.map(r=>Number(getComputedStyle(r).opacity)))
  assert(settled.length>=5&&settled.every(value=>value>.99),'all newly mounted rows must be visible after settle')
  await page.emulateMedia({reducedMotion:'reduce'})
  await update(first,'Первая')
  await page.waitForFunction(()=>document.querySelector('.queue-history-empty')?.textContent==='Начни слушать')
  await page.emulateMedia({reducedMotion:'no-preference'})
  records=await trace(async()=>{
    await key.click()
    await page.locator('.queue-shell[data-morphing=liquid]').waitFor()
    await update(second,'Вторая')
    await update(third,'Третья')
    await finish()
  })
  assertSafe(records)
  await page.close()
  console.log('PASS new history rows remain hidden during opening and closing liquid phases')
}

async function checkEmptyQueueHistory() {
  const page=await surface('player',1280,800)
  await btn(page,'Воспроизвести').waitFor()
  const song=title=>({title,artist:'VITRA',duration:96})
  const state=(title,history=[],source='Spotify.exe')=>({source,title,playing:true,
    queue:{current:song(title),previous:[],next:[song('Дальше 1'),song('Дальше 2')]},history,forward:[]})
  await setTrack(page,state('Первая песня'))
  await btn(page,'Плейлист').click()
  const list=page.getByRole('region',{name:'Плейлист'})
  const rows=()=>list.locator('li').evaluateAll(all=>all.map(li=>li.querySelector('strong')?.textContent??li.querySelector('.queue-empty')?.textContent??null))
  async function check(expected,empty) {
    await page.waitForFunction(expected=>JSON.stringify(Array.from(document.querySelectorAll('#playlist li'),li=>li.querySelector('strong')?.textContent??li.querySelector('.queue-empty')?.textContent??null))===JSON.stringify(expected),expected)
    assert.deepEqual(await rows(),expected)
    assert.equal(await list.getByText('Начни слушать',{exact:true}).count(),empty?1:0)
    assert.equal(await list.getByText('Два трека назад',{exact:true}).count(),0)
    assert.equal(await list.getByText('Предыдущий трек',{exact:true}).count(),0)
    if(empty){
      assert.equal(await list.locator('.queue-history-empty button').count(),0,'empty history must not act as a fake track')
      const marker=await list.getByText('Начни слушать',{exact:true}).evaluate(el=>getComputedStyle(el,'::after').content)
      assert(['none','normal','""'].includes(marker),'empty invitation should not show a placeholder dash')
    }
    assert.equal(await list.locator('[aria-current=true]').count(),1)
    assert(await list.getByText('Дальше 1',{exact:true}).isVisible())
    assert(await list.getByText('Дальше 2',{exact:true}).isVisible())
  }
  await check(['Начни слушать','Первая песня','Дальше 1','Дальше 2'],true)
  await setTrack(page,state('Вторая песня',[song('Первая песня')]))
  await check(['Первая песня','Вторая песня','Дальше 1','Дальше 2'],false)
  await setTrack(page,state('Третья песня',[song('Вторая песня'),song('Первая песня')]))
  await check(['Первая песня','Вторая песня','Третья песня','Дальше 1','Дальше 2'],false)
  await setTrack(page,state('Другой источник',[],'ru.yandex.desktop.music'))
  await check(['Начни слушать','Другой источник','Дальше 1','Дальше 2'],true)
  await setTrack(page,null)
  await page.locator('.no-session').waitFor()
  await setTrack(page,state('Новая сессия'))
  if(!await list.isVisible())await btn(page,'Плейлист').click()
  await check(['Начни слушать','Новая сессия','Дальше 1','Дальше 2'],true)
  for(const [width,height] of [[1280,720],[800,450],[390,844]]) {
    await page.setViewportSize({width,height})
    const box=await page.locator('.queue-shell').boundingBox()
    assert(box.x>=0&&box.y>=0&&box.x+box.width<=width&&box.y+box.height<=height,'queue needs to fit capture viewport')
    assert(await list.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  }
  await page.close()
  console.log('PASS single inert empty history, one/two real previous tracks, reset, current/next and capture-sized viewport bounds')
}

async function checkYandexQueue() {
  const page=await surface('player',1280,800)
  await btn(page,'Воспроизвести').waitFor()
  const source='ru.yandex.desktop.music'
  const song=title=>({title,artist:'VITRA',duration:96})
  const ordinary={current:song('Текущий'),previous:['Первый','Второй'].map(song),next:['Четвёртый','Пятый'].map(song)}
  await setTrack(page,{source,title:'Текущий',playing:true,queue:ordinary,history:[song('История')],forward:[]})
  await btn(page,'Плейлист').click()
  const list=page.getByRole('region',{name:'Плейлист'})
  const rows=()=>list.locator('li').evaluateAll(all=>all.map(li=>li.querySelector('strong')?.textContent??null))
  const assertRows=async expected=>{
    await page.waitForFunction(expected=>JSON.stringify(Array.from(document.querySelectorAll('#playlist li'),li=>li.querySelector('strong')?.textContent??null))===JSON.stringify(expected),expected)
    assert.deepEqual(await rows(),expected)
  }
  await assertRows(['Первый','Второй','Текущий','Четвёртый','Пятый'])
  // Wave provider can update upcoming recommendations at any time.
  const wave={current:song('Волна 1'),previous:[song('Текущий')],next:[song('Волна 2'),song('Волна 3')]}
  await setTrack(page,{source,title:'Волна 1',playing:true,queue:wave,history:[song('Текущий'),song('Второй')],forward:[]})
  await assertRows(['Второй','Текущий','Волна 1','Волна 2','Волна 3'])
  await setTrack(page,{source,title:'Волна 1',playing:true,queue:{...wave,next:[song('Новая рекомендация')]},history:[song('Текущий'),song('Второй')],forward:[]})
  await assertRows(['Второй','Текущий','Волна 1','Новая рекомендация',null])
  // Missing provider data never becomes a made-up future playlist.
  await setTrack(page,{source,title:'Волна 1',playing:true,queue:null,history:[song('Текущий'),song('Второй')],forward:[]})
  await assertRows(['Второй','Текущий','Волна 1',null,null])
  // Native previous/next commands and current title remain available.
  assert(await btn(page,'Следующий трек').isEnabled())
  assert(await btn(page,'Предыдущий трек').isEnabled())
  await setTrack(page,{source:'Spotify.exe',title:'Spotify сейчас',playing:true,queue:{current:song('Spotify сейчас'),previous:[song('Spotify прежде')],next:[song('Spotify далее')]},history:[],forward:[]})
  await assertRows(['Spotify прежде','Spotify сейчас','Spotify далее',null])
  await setTrack(page,{source,title:'Новая сессия',playing:true,queue:null,history:[],forward:[]})
  await assertRows([null,'Новая сессия',null,null])
  await page.close()
  console.log('PASS Yandex ordinary and Wave snapshots, updated recommendations, missing queue/history and Spotify source isolation')
}

async function checkTrackSelection() {
  const p = await surface('player',900,600)
  await btn(p,'Воспроизвести').waitFor()
  await p.evaluate(async () => {
    window.art = await (await fetch('/sundown.png')).arrayBuffer()
    const songs = ['A','B','C','D','E'].map(title=>({title,artist:'VITRA',duration:96}))
    let index = 2
    window.advance = ({action,expected}) => {
      if (expected && expected.title !== window.track.title) throw Error('stale selection')
      if (action === 'previous' && window.track.position > 3) { window.track.position = 0; return }
      index += action === 'next' ? 1 : action === 'previous' ? -1 : 0
      window.track = {...window.sample,...songs[index],position:0,playing:true,
        queue:{previous:songs.slice(0,index),next:songs.slice(index+1)}}
    }
    window.advance({})
    window.dispatchEvent(new Event('focus'))
  })
  await btn(p,'Плейлист').click()
  const list = p.getByRole('region',{name:'Плейлист'})
  const current = async title => {
    await list.locator('[aria-current=true]').getByText(title,{exact:true}).waitFor()
    await p.waitForFunction(()=>document.querySelector('#playlist').ariaBusy==='false')
  }
  await current('C')
  await list.locator('[aria-current] img').waitFor()
  await list.getByText('E',{exact:true}).click()
  await current('E')
  await list.locator('li').first().locator('img[src^="data:image/jpeg"]').waitFor()
  assert.deepEqual((await calls(p,'media_action')).map(a=>a.expected.title),['C','D'])
  await p.evaluate(()=>{window.track.position=24;window.dispatchEvent(new Event('focus'))})
  await p.waitForFunction(()=>Number(document.querySelector('.position input').value)>=24)
  await list.getByRole('button',{name:/D/}).press('Enter')
  await current('D')
  assert.deepEqual((await calls(p,'media_action')).map(a=>a.action),['next','next','previous','previous'])
  await list.getByText('D',{exact:true}).click()
  await btn(p,'Воспроизвести').waitFor()
  await p.evaluate(()=>{window.advance=()=>{window.track.source='another.exe'}})
  await list.getByText('B',{exact:true}).click()
  await p.getByRole('alert').waitFor()
  assert.equal((await calls(p,'media_action')).length,6)
  assert.equal(artRequests.length,0)
  await p.close()
  console.log('PASS playlist covers, verified skips, restart, pause and session change')
}

async function checkPlaylistArtwork() {
  const p = await surface('player',1200,820)
  await btn(p,'Воспроизвести').waitFor()
  const songs = Array.from({length:19},(_,i)=>({title:'Трек '+i,artist:'VITRA',image:i.toString(16).padStart(40,'0')}))
  const queue = {previous:songs.slice(0,9),next:songs.slice(10)}
  await setTrack(p,{...songs[9],queue})
  await p.waitForTimeout(500)
  assert.equal(artRequests.length,0)
  await p.evaluate(()=>window.patch({id:'music',changes:{onlineArt:true}}))
  const images = () => artRequests.filter(url=>url.hostname==='i.scdn.co').map(url=>url.pathname.split('/').pop()).sort()
  await p.waitForFunction(()=>performance.getEntriesByType('resource').filter(r=>r.name.startsWith('https://i.scdn.co/')).length>=16)
  assert.deepEqual(images(),songs.slice(1,18).filter(s=>s!==songs[9]).map(s=>s.image))
  assert.equal(await btn(p,'Плейлист').getAttribute('aria-expanded'),'false')
  await btn(p,'Плейлист').click()
  const list = p.getByRole('region',{name:'Плейлист'})
  await list.locator('img').nth(3).waitFor()
  assert.deepEqual(await list.locator('li strong').allTextContents(),songs.slice(7,12).map(s=>s.title))
  // Windows can announce the new song before the next extension response.
  await setTrack(p,{...songs[13],queue:null})
  await list.locator('[aria-current]').getByText('Трек 13').waitFor()
  assert.deepEqual(await list.locator('li strong').allTextContents(),songs.slice(11,16).map(s=>s.title))
  await list.locator('img').nth(4).waitFor()
  // Only the former ninth track entered the buffer, no repeated downloads.
  await p.waitForFunction(()=>performance.getEntriesByType('resource').filter(r=>r.name.startsWith('https://i.scdn.co/')).length>=17)
  assert.deepEqual(images(),songs.slice(1).filter(s=>s!==songs[9]).map(s=>s.image))
  await setTrack(p,{title:'Маяк',queue:{previous:[],next:[{title:'На краю лета',artist:'VITRA',duration:108}]}})
  const nextRow = list.locator('li').filter({ has: p.getByText('На краю лета', { exact: true }) })
  await nextRow.locator('img').waitFor()
  assert(artRequests.some(url=>url.pathname.endsWith('/100x100bb.jpg')))
  await p.close()
  artRequests.length=0
  console.log('PASS 8+8 preloaded covers before opening, five rows, cached Spotify transition and catalog fallback')
}

async function checkIdle(page) {
  await page.locator('.no-session .idle-player').waitFor()
  assert.equal(await page.locator('.split,.solo,.full-lyrics,.source-name,.player-body,.sleeve,.record-label,.playback,.text-prompt,.song-text,.choose-art,.choose-sync,.offset,input[type=file],dialog').count(),0)
  for (const name of ['Текст песни','Фулл текст']) {
    assert(await btn(page,name).isVisible())
    assert(await btn(page,name).isDisabled())
  }
  assert(await btn(page,'Настройки плеера').isEnabled())
  assert(await page.locator('.music-stage').evaluate(el=>getComputedStyle(el).backgroundImage.includes('forest.svg')))
  for (const name of ['Найти текст','Найти вручную','Открыть LRC или TXT','Обложка трека'])
    assert.equal(await btn(page,name).count(),0)
  assert.doesNotMatch(await page.locator('.music-stage').innerText(),/Текст не найден|Текст недоступен|Ищем текст|Без слов|не передало название/)
}
// Regression: the lyrics
// catalogue accepts a modest duration discrepancy; trusted explicit roles survive.
// MusicBrainz is a metadata hint for the editor and lyric reference search;
// it never assigns per-line roles on its own. All network/native responses
// below are synthetic and all actual network requests are intercepted.
async function checkMusicBrainzDuet() {
  const page=await surface('player',1280,800,true,'lines')
  const track={title:'Synthetic river',artist:'Alpha',album:'Fixture',duration:180,position:26,trackId:'PRIVATE-DEVICE-ID',source:'YandexMusic.exe'}
  const plain='[00:04]A paper kite rests\n[00:18]The quiet lamp glows'
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Lrclib-Client'}
  const record={trackName:track.title,artistName:track.artist,albumName:track.album,duration:180,id:700,syncedLyrics:plain}
  const mbid='11111111-2222-4333-8444-555555555555'
  const match={id:mbid,title:track.title,length:180000,'artist-credit':[{name:'Alpha',artist:{name:'Alpha'}}],releases:[{title:track.album}]}
  const detail={...match,relations:[
    {type:'vocal','target-type':'artist',artist:{name:'Alpha'},attributes:['lead vocals']},
    {type:'vocal','target-type':'artist',artist:{name:'Beta'},attributes:['guest','lead vocals']},
    {type:'vocal','target-type':'artist',artist:{name:'Choir'},attributes:['guest','backing vocals']},
    {type:'producer','target-type':'artist',artist:{name:'Producer'},attributes:[]},
  ]}
  const click=name=>btn(page,name).click()
  const open=async()=>{await click('Настройки плеера');await click('Duet Mode')}
  await page.route('https://lrclib.net/**',route=>route.fulfill({headers,json:[record]}))
  await setTrack(page,{...track,title:'Offline example'})
  await page.getByLabel('Файл с текстом').setInputFiles({name:'offline.lrc',mimeType:'text/plain',buffer:Buffer.from(plain)})
  await page.locator('.song-line.current').waitFor()
  await page.waitForTimeout(600)
  assert.deepEqual(await page.evaluate(()=>window.mbCalls),[],'no catalogue request before network consent')
  await page.evaluate(({match,detail})=>{window.mbSearch={recordings:[match]};window.mbLookup=detail},{match,detail})
  await setTrack(page,track)
  await click('Включить поиск')
  await page.locator('.song-line.current').waitFor()
  await page.waitForFunction(()=>window.mbCalls.some(c=>c.method==='musicbrainz_recording'))
  await open()
  await page.getByText(/Дуэт обнаружен, партии не размечены.*Alpha.*Beta/).waitFor()
  assert.equal(await page.locator('[data-voice]').count(),0,'catalogue metadata alone must not invent speakers')
  const calls=await page.evaluate(()=>window.mbCalls)
  assert.equal(calls.filter(c=>c.method==='musicbrainz_recordings').length,1)
  assert.equal(calls.filter(c=>c.method==='musicbrainz_recording').length,1)
  assert(!JSON.stringify(calls).includes('PRIVATE-DEVICE-ID'),'do not transmit device track ID')
  assert(!JSON.stringify(calls).includes('paper kite'),'do not transmit lyrics')
  await click('Исправить партии')
  await btn(page,'Beta').waitFor()
  assert.equal(await btn(page,'Choir').count(),0)
  assert.equal(await btn(page,'Producer').count(),0)
  await click('Beta')
  await click('Применить')
  await page.locator('.current [data-voice=right]').waitFor()
  await page.keyboard.press('Escape')
  await click('Выключено')
  assert.equal(await page.locator('[data-voice]').count(),0)
  await click('Автоматически')
  await page.locator('.current [data-voice=right]').waitFor()
  assert.equal((await page.evaluate(()=>window.mbCalls)).length,calls.length,'cached metadata avoids duplicate lookup')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await setTrack(page,{...track,title:'Unrelated offline',artist:'Zeta',source:'Spotify.exe'})
  await page.waitForFunction(()=>document.querySelector('.record-label strong')?.textContent==='Unrelated offline')
  assert.equal(await page.locator('[data-voice=right]').count(),0,'old manual/source roles cannot leak')
  await page.close()
  const guest=await surface('player',1280,800,true,'lines')
  await guest.route('https://lrclib.net/**',route=>route.fulfill({headers,json:[record]}))
  await guest.evaluate(({match,detail})=>{window.mbSearch={recordings:[match]};window.mbLookup={...detail,relations:detail.relations.filter(r=>r.artist.name!=='Alpha')}},{match,detail})
  await setTrack(guest,track)
  await btn(guest,'Включить поиск').click()
  await guest.locator('.song-line.current').waitFor()
  await guest.waitForFunction(()=>window.mbCalls.some(c=>c.method==='musicbrainz_recording'))
  await btn(guest,'Настройки плеера').click()
  await btn(guest,'Duet Mode').click()
  await guest.getByText(/Дополнительный вокалист найден, партии не размечены.*Beta/).waitFor()
  assert.equal(await guest.locator('[data-voice]').count(),0,'one verified additional vocalist is not proof of two lead parts')
  await guest.keyboard.press('Escape')
  await guest.keyboard.press('Escape')
  const heldId='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
  record.trackName='Held metadata';record.id=701
  await guest.evaluate(({match,heldId})=>{window.mbSearch={recordings:[{...match,id:heldId,title:'Held metadata'}]};window.mbHold=true},{match,heldId})
  await setTrack(guest,{...track,title:'Held metadata',trackId:'held'})
  await guest.waitForFunction(()=>typeof window.mbRelease==='function')
  record.trackName='New metadata';record.id=702
  await guest.evaluate(()=>{window.mbHold=false;window.mbSearch={recordings:[]}})
  await setTrack(guest,{...track,title:'New metadata',trackId:'new',source:'Spotify.exe'})
  await guest.waitForFunction(()=>window.mbCalls.some(c=>c.method==='musicbrainz_recordings'&&c.args.title==='New metadata'))
  await guest.evaluate(()=>window.mbRelease())
  await guest.waitForTimeout(600)
  assert(!(await guest.evaluate(()=>window.mbCalls)).some(c=>c.method==='musicbrainz_recording'&&c.args.id===heldId),'stale metadata search must never start detail lookup')
  assert.equal(await guest.locator('[data-voice]').count(),0)
  await guest.close()
  console.log('PASS confirmed additional vocalist status distinct from a fully verified duet and stale native metadata cancellation')
  console.log('PASS MusicBrainz UI verified hidden guest, no invented roles or non-vocal names, offline consent, manual override and source/cache isolation')
}

// An expired layout is useful on a transient outage, but never when fresh
// sources contradict its assignments. Fresh conflict-only evidence wins.
async function checkDuetStaleConflict() {
  const page=await surface('player',1280,800,true,'lines')
  const track={title:'Synthetic conflict',artist:'Alpha feat. Beta',album:'Fixture',duration:180,position:26}
  const text='[00:04]A paper kite rests\n[00:18]The quiet lamp glows'
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Lrclib-Client'}
  const record={trackName:track.title,artistName:track.artist,albumName:track.album,duration:180,id:803,syncedLyrics:text}
  const ref1={...record,id:804,plainLyrics:'[Verse: Alpha]\nA paper kite rests\n[Verse: Beta]\nThe quiet lamp glows'}
  const ref2={...record,id:805,plainLyrics:'[Verse: Beta]\nA paper kite rests\n[Verse: Alpha]\nThe quiet lamp glows'}
  let conflict=false
  await page.route('https://lrclib.net/**',route=>{
    const url=new URL(route.request().url())
    return route.fulfill({headers,json:url.pathname==='/api/search' ? conflict?[ref1,ref2]:[ref1] : [record]})
  })
  // An invalid community response simulates a transient source outage without
  // fetching a real catalogue or adding expected browser network error logs.
  await page.route('https://raw.githubusercontent.com/**',route=>route.fulfill({headers,body:'temporarily unavailable'}))
  await btn(page,'Включить поиск').waitFor()
  await page.evaluate(()=>window.patch({id:'music',changes:{duetCommunity:true}}))
  await setTrack(page,track)
  await btn(page,'Включить поиск').click()
  await page.locator('.current [data-voice=right]').waitFor()
  await btn(page,'Настройки плеера').click()
  await btn(page,'Duet Mode').click()
  await btn(page,'Выключено').click()
  const expired=await page.evaluate(()=>{
    const key=JSON.parse(localStorage.getItem('duet-recent'))[0]
    const entry=JSON.parse(localStorage.getItem(key))
    localStorage.setItem(key,JSON.stringify({...entry,until:1}))
    return key
  })
  conflict=true
  await btn(page,'Автоматически').click()
  await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.until>Date.now(),expired)
  assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).result,expired),null,'fresh contradictory evidence invalidates old layout despite other source failure')
  await page.locator('[data-voice]').first().waitFor({state:'detached'})
  assert.equal(await page.locator('[data-voice]').count(),0)
  await page.close()
  console.log('PASS expired duet cache cannot override fresh conflicting evidence even when another provider fails')
}

async function checkSpotifyCatalogLyrics() {
  const page=await surface('player',1280,800,true,'lines')
  const raw={title:'Synthetic late catalog',artist:'Alpha',album:'Fixture',duration:265.042,position:26,source:'Spotify.exe'}
  const current={title:raw.title,artist:'Alpha & Beta',album:raw.album,duration:283.4,trackId:'spotify:track:'+'A'.repeat(22),artists:['Alpha','Beta'],catalogVerified:true,image:'e'.repeat(40)}
  const queue={current,previous:[{title:'Synthetic before',artist:'Alpha',duration:100}],next:[{title:'Synthetic next',artist:'Beta',duration:90}]}
  const full='[Vocal: Alpha]\n[00:04]A paper kite rests\n[Vocal: Beta]\n[00:25]The quiet lamp glows'
  const fallback='[00:04]A flat sheet rests\n[00:25]An unmarked sheet remains'
  const manual='[00:04]My own paper rests\n[00:25]My own lantern glows'
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Lrclib-Client'}
  const search=[]
  await page.route('https://lrclib.net/**',route=>{
    const url=new URL(route.request().url());search.push(url.searchParams.toString())
    const guest=(url.searchParams.get('artist_name')||url.searchParams.get('q')||'').includes('Beta')
    return route.fulfill({headers,json:[{trackName:raw.title,artistName:guest?'Alpha & Beta':'Alpha',albumName:raw.album,duration:guest?283.4:265,id:guest?626:625,syncedLyrics:guest?full:fallback}]})
  })
  await page.evaluate(()=>window.mbFailure=true)
  // Old/unpaired bridge and raw playback retain the short exact lyrics match.
  await setTrack(page,{...raw,queue:{...queue,current:{...current,catalogVerified:undefined,artists:undefined,trackId:undefined}}})
  await btn(page,'Включить поиск').click()
  const active=page.locator('.song-line.current')
  await active.filter({hasText:'An unmarked sheet remains'}).waitFor()
  assert.equal(await page.locator('[data-voice]').count(),0)
  const before=search.length
  // Same actual track, now native verified metadata arrives. Do not retain the old shorter cached result.
  await setTrack(page,{...raw,queue})
  await active.filter({hasText:'The quiet lamp glows'}).locator('[data-voice=right]').waitFor()
  assert(search.slice(before).some(q=>q.includes('Beta')),'verified full artist list must reach lyric lookup')
  const range=page.getByRole('slider',{name:'Позиция трека'})
  assert.equal(Number(await range.getAttribute('max')),265.042,'playback slider max must stay raw, not catalog duration')
  assert(Math.abs(Number(await range.inputValue())-26)<.12,'playback time must not be remapped')
  await range.press('ArrowRight')
  await page.waitForFunction(()=>window.calls.some(c=>c.method==='media_action'&&c.args.action==='seek'&&Math.abs(c.args.at-31)<.15))
  await btn(page,'Плейлист').click()
  const playlist=page.getByRole('region',{name:'Плейлист'})
  await playlist.getByText('Synthetic before').waitFor();await playlist.getByText('Synthetic next').waitFor()
  await playlist.locator('[aria-current=true]').getByText(raw.title,{exact:true}).waitFor()
  await page.keyboard.press('Escape')
  // A stale Spotify queue in a newly selected non-Spotify source cannot enrich its identity.
  await setTrack(page,{...raw,source:'YandexMusic.exe',queue})
  await active.filter({hasText:'An unmarked sheet remains'}).waitFor()
  await page.locator('[data-voice]').first().waitFor({state:'detached'})
  await setTrack(page,{...raw,title:'Different synthetic track',queue})
  await page.waitForFunction(()=>document.querySelector('.record-label strong')?.textContent==='Different synthetic track')
  await page.locator('[data-voice]').first().waitFor({state:'detached'})
  await setTrack(page,{...raw,queue})
  await active.filter({hasText:'The quiet lamp glows'}).locator('[data-voice=right]').waitFor()
  await page.getByLabel('Файл с текстом').setInputFiles({name:'manual.lrc',mimeType:'text/plain',buffer:Buffer.from(manual)})
  await active.filter({hasText:'My own lantern glows'}).waitFor()
  await btn(page,'Настройки плеера').click();await btn(page,'Duet Mode').click();await btn(page,'Исправить партии').click()
  await btn(page,'Beta').click();await btn(page,'Применить').click()
  await active.locator('[data-voice=right]').waitFor()
  await page.keyboard.press('Escape');await page.keyboard.press('Escape');await page.keyboard.press('Escape')
  await setTrack(page,{...raw,queue:null})
  await active.filter({hasText:'My own lantern glows'}).locator('[data-attribution=single_performer]').waitFor()
  await setTrack(page,{...raw,queue})
  await active.filter({hasText:'My own lantern glows'}).locator('[data-voice=right]').waitFor()
  await page.close()
  console.log('PASS Spotify catalog enrichment updates stale short lookup, hidden guest, provider failure, raw playback time/seek, queue and durable local import')
  const held=await surface('player',1280,800,true,'lines')
  let release,requested
  const waiting=new Promise(resolve=>{release=resolve})
  const started=new Promise(resolve=>{requested=resolve})
  await held.route('https://lrclib.net/**',async route=>{
    const url=new URL(route.request().url()), guest=(url.searchParams.get('artist_name')||url.searchParams.get('q')||'').includes('Beta')
    if(guest){requested();await waiting}
    return route.fulfill({headers,json:[{trackName:raw.title,artistName:guest?'Alpha & Beta':'Alpha',albumName:raw.album,duration:guest?283.4:265,id:guest?626:625,syncedLyrics:guest?full:fallback}]}).catch(()=>{})
  })
  await setTrack(held,{...raw,queue})
  await btn(held,'Включить поиск').click()
  await Promise.race([started,new Promise((_,reject)=>setTimeout(()=>reject(Error('catalog guest request never started')),6500))])
  await setTrack(held,{...raw,source:'YandexMusic.exe',queue})
  await held.locator('.song-line.current').filter({hasText:'An unmarked sheet remains'}).waitFor()
  release()
  await held.waitForTimeout(500)
  assert.equal(await held.locator('.song-line.current').filter({hasText:'An unmarked sheet remains'}).count(),1)
  assert.equal(await held.locator('[data-voice]').count(),0,'late catalog lyrics cannot cross source boundaries')
  await held.close()
  console.log('PASS stale awaited Spotify guest lyric lookup does not overwrite new source')
}
async function checkAlternateAnnotationSearch() {
  const page=await surface('player',1280,800,true,'lines')
  const raw={title:'Synthetic annotated lanterns',artist:'Alpha',album:'Fixture',duration:265.042,position:26,source:'Spotify.exe'}
  const catalog={title:raw.title,artist:'Alpha & Beta',album:raw.album,duration:283.4,trackId:'spotify:track:'+'B'.repeat(22),artists:['Alpha','Beta'],isrc:'USABC2300001',catalogVerified:true}
  const track={...raw,queue:{current:catalog,previous:[],next:[]}}
  const text='[00:04]A paper kite rests\n[00:25]The quiet lamp glows\n[00:41]Silver dust falls'
  const marked='[Vocal: Alpha]\nA paper kite rests\n[Vocal: Beta]\nThe quiet lamp glows\nSilver dust falls'
  const wrong='[Vocal: Alpha]\nA paper kite rests\nThe quiet lamp glows\n[Vocal: Beta]\nSilver dust falls'
  const selected={trackName:raw.title,artistName:'Alpha',albumName:raw.album,duration:277.1,id:901,syncedLyrics:text}
  const exact={trackName:raw.title,artistName:'Alpha, Beta',albumName:raw.album,duration:283.4,id:902,isrc:catalog.isrc,plainLyrics:marked}
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Lrclib-Client'}
  const queries=[]
  await page.route('https://lrclib.net/**',route=>{
    const url=new URL(route.request().url());queries.push(url)
    const combined=(url.searchParams.get('artist_name')||'').includes('Alpha')&&(url.searchParams.get('artist_name')||'').includes('Beta')
    const rows=url.pathname==='/api/search'&&combined?[exact,{...exact,id:903,isrc:'USABC2300002',plainLyrics:wrong}]:[selected]
    return route.fulfill({headers,json:rows})
  })
  await setTrack(page,track)
  await page.locator('.record-label strong').filter({hasText:raw.title}).waitFor()
  await page.waitForTimeout(500)
  assert.deepEqual(queries,[],'no annotation or lyrics request before online consent')
  await btn(page,'Включить поиск').click()
  const current=page.locator('.song-line.current')
  await current.filter({hasText:'The quiet lamp glows'}).locator('[data-voice=right]').waitFor()
  assert(queries.some(u=>u.pathname==='/api/search'&&/Alpha.*Beta/.test(u.searchParams.get('artist_name')||'')),'combined credit lookup reached marked alternate')
  const position=page.getByRole('slider',{name:'Позиция трека'})
  assert.equal(Number(await position.getAttribute('max')),raw.duration)
  await setTrack(page,{...track,position:18})
  await current.filter({hasText:'A paper kite rests'}).locator('[data-voice=left]').waitFor()
  await setTrack(page,{...track,position:26})
  await current.filter({hasText:'The quiet lamp glows'}).locator('[data-voice=right]').waitFor()
  await btn(page,'Настройки плеера').click();await btn(page,'Duet Mode').click()
  await page.getByText('Источник партий · LRCLIB').waitFor()
  const before=queries.length
  await btn(page,'Выключено').click();assert.equal(await page.locator('[data-voice]').count(),0)
  await btn(page,'Автоматически').click();await current.locator('[data-voice=right]').waitFor()
  assert.equal(queries.length,before,'confirmed roles reuse new automatic cache')
  await page.close()
  console.log('PASS alternate LRCLIB annotation found through combined credit, wrong ISRC ignored, selected lyric timing/seek and consent/cache preserved')
}
async function checkDuetDurationGap() {
  const page=await surface('player',1280,800,true,'lines')
  const track={title:'Synthetic sample',artist:'Alpha feat. Beta',album:'Fixture',duration:180,position:26}
  const text='[Verse: Alpha]\n[00:04]A paper kite rests\n[Verse: Beta]\n[00:18]The quiet lamp glows'
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Lrclib-Client'}
  await page.route('https://lrclib.net/**',route=>route.fulfill({headers,json:[{trackName:track.title,artistName:track.artist,albumName:track.album,duration:186,syncedLyrics:text,id:42}]}))
  await setTrack(page,track)
  await btn(page,'Включить поиск').click()
  const current=page.locator('.song-line.current')
  await current.filter({hasText:'The quiet lamp glows'}).waitFor()
  await page.waitForTimeout(700)
  await current.locator('[data-voice=right]').waitFor()
  const online=await current.locator('[data-voice=right]').count()
  await page.getByLabel('Файл с текстом').setInputFiles({name:'synthetic.lrc',mimeType:'text/plain',buffer:Buffer.from(text)})
  await current.locator('[data-voice=right]').waitFor()
  await page.waitForTimeout(700)
  await current.locator('[data-voice=right]').waitFor()
  const local=await current.locator('[data-voice=right]').count()
  assert.equal(online,1,'online trusted explicit tags survive accepted duration mismatch')
  assert.equal(local,1,'same explicit tagged local text retains correct Beta side')
  await page.close()
  console.log('PASS accepted 186s catalogue for 180s playback preserves explicit roles just like local LRC')
}

async function checkDuet() {
  const p=await surface('player',1280,800,true,'words')
  const click=name=>btn(p,name).click()
  const open=async()=>{ await click('Настройки плеера'); await click('Duet Mode') }
  const close=async()=>{ await p.keyboard.press('Escape'); await p.keyboard.press('Escape') }
  const file=(label,name,raw)=>p.getByLabel(label).setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(raw)})
  const load=raw=>file('Файл с текстом','test.lrc',raw)
  const voices=p.locator('[data-voice]')
  const current=p.locator('.song-line.current')
  const transcript='[00:04]Гаснет свет\n[00:12]Зажигаются окна\n[00:25]<00:25>Поезд <00:27>уходит\n[00:30]Утро\n[00:40]Море'
  const reference='[Verse 1: Анна]\nГаснет свет\n[Verse 2: Никита]\nЗажигаются окна\nПоезд уходит!\n[Chorus: Both]\nУтро\n[Verse 3: Анна]\nМоре'
  await setTrack(p,{artist:'Анна feat. Никита'})
  await p.locator('.text-prompt').waitFor()
  await load(transcript)
  await current.locator('.singing').waitFor()
  const style=el=>el.evaluate(n=>{
    const s=getComputedStyle(n)
    return [s.fontFamily,s.fontSize,s.fontWeight,s.lineHeight,s.letterSpacing,s.color]
  })
  const base=await style(current.locator('.line-content'))
  assert.equal(await voices.count(),0)
  await open()
  assert.equal(await btn(p,'Автоматически').getAttribute('aria-pressed'),'true')
  await file('Файл с партиями','roles.txt',reference)
  await current.locator('[data-voice=right]').waitFor()
  assert.deepEqual(await style(current.locator('.singing')),base)
  assert.equal(await current.locator('.singing').textContent(),'Поезд ')
  const position=()=>voices.evaluateAll(nodes=>nodes.map(el=>{
    const box=el.closest('.line-content').getBoundingClientRect(), r=el.getBoundingClientRect()
    return Math.abs(r.left-box.left)<2?'left':Math.abs(r.right-box.right)<2?'right':
      Math.abs(r.left+r.right-box.left-box.right)<2?'center':'outside'
  }))
  const order=['left','right','right','center','left']
  assert.deepEqual(await position(),order)
  assert.equal(await p.locator('.vocal-name').count(),0)
  await p.getByRole('switch',{name:'Имена при смене партии'}).click()
  assert.deepEqual(await p.locator('.vocal-name').allTextContents(),['Анна','Никита','Вместе','Анна'])
  if (process.env.VITRA_PREVIEWS) await p.screenshot({path:'output/VITRA-0.2.31-settings.png'})
  await p.getByRole('switch',{name:'Поменять стороны'}).click()
  assert.deepEqual(await position(),['right','left','left','center','right'])
  await click('Выключено')
  assert.equal(await voices.count(),0)
  assert.equal(await current.locator('.singing').textContent(),'Поезд ')
  await click('Автоматически')
  await current.locator('[data-voice=left]').waitFor()
  await p.getByRole('switch',{name:'Поменять стороны'}).click()
  await close()
  await click('Фулл текст')
  assert.deepEqual(await position(),order)
  if (process.env.VITRA_PREVIEWS) await p.screenshot({path:'output/VITRA-0.2.31-duet.png'})
  await voices.last().click()
  assert.equal((await calls(p,'media_action')).at(-1).at,40)
  await p.waitForFunction(()=>document.querySelector('.current')?.textContent.includes('Море'))
  await open()
  await click('Убрать разметку')
  await voices.first().waitFor({state:'detached'})
  await close()
  const overlap='[Куплет: Анна]\n[00:02]Свет\n[Куплет: Никита]\n[00:25]<00:25>Капли <00:27>воды\n[Бэк-вокал: Анна]\n[00:25]<00:25>Тихий <00:28>дождь\n[Куплет: Оля]\n[00:30]Ветер'
  await load(overlap)
  await p.locator('.backing-vocal').waitFor()
  await p.locator('.backing-vocal').click()
  await current.locator('.backing-vocal .singing').waitFor()
  assert.equal(await current.locator('.singing').count(),2)
  assert(await current.locator('.backing-vocal').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)<parseFloat(getComputedStyle(el.parentElement).fontSize)))
  assert.equal(await p.locator('.vocal-name').count(),3)
  assert(!(await p.locator('.vocal-name').allTextContents()).includes('Оля'),'one-off unverified extra label must remain unknown')
  await load('[00:02]Далеко\n[00:25]<00:25>Город <00:28>(эхо)\n[00:40]Мост')
  await open()
  await file('Файл с партиями','vocals.txt','[Verse: Анна]\nДалеко\nГород\n[Background: Никита]\nЭхо\n[Verse: Никита]\nМост')
  await current.locator('.backing-vocal .waiting').waitFor()
  assert.equal(await current.locator('.singing').textContent(),'Город ')
  assert.equal(await current.locator('.waiting').textContent(),'(эхо)')
  await file('Файл с партиями','dialogue.txt','[Verse: Анна]\nДалеко\nГород\n[Verse: Никита]\nЭхо\nМост')
  await current.locator('.backing-vocal').waitFor({state:'detached'})
  await current.locator('[data-voice=right] .waiting').waitFor()
  assert.equal(await current.locator('[data-voice=left] .singing').textContent(),'Город ')
  assert.equal(await current.locator('[data-voice=right] .waiting').textContent(),'(эхо)')
  assert.equal((await style(current.locator('[data-voice=right]')))[1],(await style(current.locator('[data-voice=left]')))[1])
  await close()
  await setTrack(p,{source:'YandexMusic.exe',title:'Другая запись'})
  await p.locator('.text-prompt').waitFor()
  assert.equal(await voices.count(),0)
  await p.close()
  console.log('PASS Duet Mode, role import, physical alignment, labels, swap, off, full lyrics, overlapping words and seek')
}
async function checkDuetEditor() {
  const p=await surface('player',1280,800,true,'words')
  const track={artist:'Лена × Аня',title:'Письмо',duration:96,album:'Альбом',trackId:'first'}
  const current=p.locator('.song-line.current')
  const click=name=>btn(p,name).click()
  const open=async()=>{ await click('Настройки плеера'); await click('Duet Mode'); await click('Исправить партии') }
  const lines='[Verse 1: Лена]\n[00:04]Свет\n[00:25]<00:25>Берег <00:27>реки\n[Verse 2: Аня]\n[00:31]Окна\n[00:40]День'
  const load=()=>p.getByLabel('Файл с текстом').setInputFiles({name:'test.lrc',mimeType:'text/plain',buffer:Buffer.from(lines)})
  const roles=()=>p.locator('[data-voice]').evaluateAll(els=>els.map(e=>e.dataset.voice))
  const state=()=>current.locator('[data-voice]').getAttribute('data-attribution')
  await setTrack(p,track)
  await p.locator('.text-prompt').waitFor()
  await load()
  await current.locator('[data-voice=left] .singing').waitFor()
  await open()
  assert.equal(await p.getByLabel('С какой строки').inputValue(),'1')
  await click('Лена'); await click('Аня'); await click('Применить')
  await current.locator('[data-voice=right] .singing').waitFor()
  assert.equal(await state(),'single_performer')
  assert.deepEqual(await roles(),['left','right','right','right'])
  await click('Выбрать весь раздел')
  await click('Аня'); await click('Применить (2)')
  await current.locator('[data-voice=center] .singing').waitFor()
  assert.equal(await state(),'multiple_performers')
  await p.getByLabel('С какой строки').selectOption('1')
  await click('Исполнитель неизвестен')
  await current.locator('[data-attribution=unknown]').waitFor()
  assert.equal(await current.locator('.vocal-name').count(),0)
  assert.equal(await current.locator('.singing').textContent(),'Берег ')
  const center=await current.locator('[data-voice]').evaluate(v=>{
    const a=v.getBoundingClientRect(),b=v.parentElement.getBoundingClientRect()
    return Math.abs(a.left+a.right-b.left-b.right)<2
  })
  assert(center)
  await p.getByLabel('С какой строки').selectOption('2')
  await p.getByLabel('По какую строку').selectOption('3')
  await click('Аня')
  await p.getByLabel('Имя исполнителя').fill('Саша')
  await click('Добавить имя')
  await click('Применить (2)')
  assert.deepEqual(await roles(),['center','center','left','left'])
  assert(await p.locator('.vocal-name').allTextContents().then(labels=>labels.includes('Саша')))
  assert.equal(await p.locator('.duet-editor').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true)
  await p.reload()
  await setTrack(p,track)
  await current.locator('[data-attribution=unknown] .singing').waitFor()
  assert.deepEqual(await roles(),['center','center','left','left'])
  await setTrack(p,{...track,trackId:'different'})
  await current.locator('[data-voice=left]').waitFor()
  assert.deepEqual(await roles(),['left','left','right','right'])
  await setTrack(p,track)
  await current.locator('[data-attribution=unknown]').waitFor()
  await open()
  await click('Снять правку')
  await current.locator('[data-voice=left]').waitFor()
  await click('Сбросить все правки песни')
  await click('Подтвердить сброс')
  assert.deepEqual(await roles(),['left','left','right','right'])
  assert.equal(await p.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('duet-edits:'))),false)
  await p.close()
  console.log('PASS manual line, whole section, custom range, unknown centered, separate track IDs, offline reload and reset')
}
async function checkUnmarkedEditor() {
  const p=await surface('player',1250,750,true,'lines')
  const track={artist:'Ветер with Поле',title:'Проба',album:'Вечер'}
  await setTrack(p,track)
  await p.locator('.text-prompt').waitFor()
  const load=text=>p.getByLabel('Файл с текстом').setInputFiles({name:'sample.lrc',mimeType:'text/plain',buffer:Buffer.from(text)})
  const raw='[00:04]Один\n[00:25]Два\n[00:31]Три'
  await load(raw)
  await p.locator('.song-line.current').waitFor()
  const click=n=>btn(p,n).click()
  await click('Настройки плеера')
  await click('Duet Mode')
  await p.getByText('Для этой записи нет подтверждённых партий.').waitFor()
  await click('Исправить партии')
  await click('Поле')
  await click('Применить')
  await p.locator('.current [data-voice=right]').waitFor()
  assert.equal(await p.locator('[data-voice=center]').count(),2)
  await p.keyboard.press('Escape')
  await click('Выключено')
  assert.equal(await p.locator('[data-voice]').count(),0)
  await click('Автоматически')
  await p.locator('.current [data-voice=right]').waitFor()
  await load(raw.replace('Два','Новое'))
  await p.locator('.song-line.current').filter({hasText:'Новое'}).waitFor()
  await p.getByText('Для этой записи нет подтверждённых партий.').waitFor()
  assert.equal(await p.locator('[data-voice]').count(),0)
  await load(raw)
  await p.locator('.current [data-voice=right]').waitFor()
  assert.deepEqual(errors,[])
  console.log('PASS line-only LRC without any automatic labels, secondary side, opt-out, isolated text versions, restore')
  await p.close()
}
async function checkSpotifyDuet() {
  const p=await surface('player',1280,720,true,'words')
  const track={artist:'Lady Gaga',title:'Die With A Smile',album:'MAYHEM',duration:239.668,position:39.915}
  await p.evaluate(async track=>{
    const {artist,title,album}=track
    const key='song:'+JSON.stringify([artist,title,album])
    const song={artist,title,album,duration:240}
    const recording={id:38798955,title,artist,duration:239}
    const text=['00:09.2','00:29.4','00:44.8','01:25','01:46.9','02:02.3','03:10.9','03:47.3']
      .map((time,i)=>'['+time+']Test '+i).join('\n')
    localStorage.setItem('lrclib:'+key,JSON.stringify({text,recording,source:'LRCLIB',priority:'words',duration:240,searchVersion:2,checkedAt:Date.now()}))
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([song,recording,text,'',false])))
    const old='duet:1:'+Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
    localStorage.setItem(old,JSON.stringify({result:null,until:Date.now()+86400000}))
  },track)
  await setTrack(p,track)
  await btn(p,'Включить поиск').click()
  await p.locator('.current [data-voice=right]').waitFor()
  await btn(p,'Настройки плеера').click()
  const menu=btn(p,'Duet Mode')
  assert.equal(await menu.locator('small').textContent(),'Активен')
  assert(await menu.evaluate(b=>b.getBoundingClientRect().bottom<=b.parentElement.getBoundingClientRect().bottom))
  await p.keyboard.press('Escape')
  for (const [position,side] of [[85.4,'left'],[107,'center'],[10,'right']]) {
    await setTrack(p,{...track,position})
    await p.locator('.current [data-voice='+side+']').waitFor()
  }
  await p.close()
  console.log('PASS Spotify MAYHEM edition, cached negative result upgrade, status and seek')
}
async function checkDuetNetwork() {
  const p=await surface('player',1280,800,true,'lines')
  // Both the service and the AMLL index credit one artist. Only the TTML
  // itself identifies the guest, including an explicitly marked backing part.
  const track={artist:'Река и море',title:'Над водой'}
  const record={trackName:track.title,artistName:track.artist,duration:96,id:77,
    syncedLyrics:'[00:04]Свет\n[00:25]<00:25>Берег <00:26>реки\n[00:31]Окна\n[00:31]Эхо'}
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Lrclib-Client'}
  const requests=[]
  const id='12345-456,789-aDd3kjN5.ttml'
  const index={metadata:[['artists',[track.artist]],['musicName',[track.title]]],rawLyricFile:id}
  const xml='<tt xmlns:ttm="http://www.w3.org/ns/ttml#metadata"><head><metadata>'+
    '<ttm:agent xml:id="v1"><ttm:name>Река и море</ttm:name></ttm:agent>'+
    '<ttm:agent xml:id="v2"><ttm:name>Анна</ttm:name></ttm:agent></metadata></head><body>'+
    '<p ttm:agent="v1">Свет</p><p ttm:agent="v2">Берег реки</p>'+
    '<p ttm:agent="v1">Окна<span ttm:agent="v2" ttm:role="x-bg">Эхо</span></p></body></tt>'
  await p.route('https://lrclib.net/**',route=>route.fulfill({headers,json:[record]}))
  await p.route('https://raw.githubusercontent.com/**',route=>{
    const url=new URL(route.request().url())
    requests.push(url.pathname.split('/').pop())
    return route.fulfill({headers,body:url.pathname.endsWith('.jsonl')?JSON.stringify(index):xml})
  })
  await setTrack(p,track)
  await btn(p,'Включить поиск').click()
  await p.locator('.song-line.current').waitFor()
  await btn(p,'Настройки плеера').click()
  await btn(p,'Duet Mode').click()
  await p.getByText('Для этой записи нет подтверждённых партий.').waitFor()
  assert.deepEqual(requests,[])
  await p.getByRole('switch',{name:'Искать партии в AMLL'}).click()
  await p.locator('.current [data-voice=right]').waitFor()
  assert.equal(await p.locator('.backing-vocal').textContent(),'Эхо')
  assert.equal(await p.locator('.singing').count(),0)
  assert.deepEqual(requests,['raw-lyrics-index.jsonl',id])
  await btn(p,'Выключено').click()
  assert.equal(await p.locator('[data-voice]').count(),0)
  await btn(p,'Автоматически').click()
  await p.locator('.current [data-voice=right]').waitFor()
  assert.equal(requests.length,2)
  // Hold a second recording's response while the service changes. Its
  // annotation must never reach the new track or overwrite the old cache.
  const delayed = {...track,album:'Radio',artist:'Река и море & Анна'}
  record.id=78
  let release
  const hold = new Promise(resolve=>{ release=resolve })
  await p.route('https://raw.githubusercontent.com/**/raw-lyrics/*.ttml',async route=>{
    await hold
    await route.fulfill({headers,body:xml}).catch(()=>{})
  })
  const started = p.waitForRequest('https://raw.githubusercontent.com/**/raw-lyrics/*.ttml')
  await setTrack(p,delayed)
  await started
  await setTrack(p,{source:'YandexMusic.exe',title:'Соло',artist:'Инна'})
  await p.locator('[data-voice]').first().waitFor({state:'detached'})
  release()
  await p.waitForFunction(()=>document.querySelector('.record-label strong')?.textContent==='Соло')
  assert.equal(await p.locator('[data-voice]').count(),0)
  await p.close()
  console.log('PASS one artist across service, LRCLIB and AMLL, actual worker, TTML, post-processing cache, line priority')
}
async function checkCompanionSearch() {
  const p=await surface('player',1280,800,true,'words')
  const track={artist:'Река',title:'Зима',album:'Сезоны',duration:96}
  const record={trackName:track.title,artistName:track.artist,duration:108,id:638,
    syncedLyrics:'[00:04]Свет\n[00:25]<00:25>Берег <00:26>реки\n[00:31]Окна'}
  const collaboration={...record,artistName:'Река & Анна',id:639}
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Lrclib-Client'}
  const log=[]
  await p.route('https://lrclib.net/**',route=>{
    const url=new URL(route.request().url())
    log.push(url.pathname)
    if(url.pathname==='/api/search')return route.fulfill({headers,json:[
      {...collaboration,id:640,plainLyrics:'[Куплет: Анна]\nДалеко за горизонтом\n[Припев: Река]\nУтро'},
      {...collaboration,plainLyrics:'[Река]\nСвет\n[Анна]\nБерег\nреки!\n[Обе]\nОкна'}]})
    return route.fulfill({headers,json:[record]})
  })
  await setTrack(p,track)
  await btn(p,'Включить поиск').click()
  await p.locator('.current [data-voice=right]').waitFor()
  assert.equal(await p.locator('.current .singing').count(),1)
  await setTrack(p,{...track,position:31.5})
  await p.locator('.current [data-voice=center]').waitFor()
  assert.deepEqual(log,['/api/v2/search','/api/search'])
  await btn(p,'Настройки плеера').click()
  await btn(p,'Duet Mode').click()
  await p.getByText('Источник партий · LRCLIB').waitFor()
  await btn(p,'Выключено').click()
  await btn(p,'Автоматически').click()
  await p.locator('.current [data-voice=center]').waitFor()
  assert.equal(log.length,2)
  await btn(p,'Выключено').click()
  const expired=await p.evaluate(()=>{
    const key=JSON.parse(localStorage.getItem('duet-recent'))[0]
    const entry=JSON.parse(localStorage.getItem(key))
    localStorage.setItem(key,JSON.stringify({...entry,until:1}))
    return key
  })
  // Keep the validated layout through an unsuccessful background refresh.
  // The new bounded search attempts v1 and one v2 metadata lookup before giving up.
  const refresh=[]
  await p.route(/^https:\/\/lrclib\.net\/api\/(?:v2\/)?search\?/,r=>{
    refresh.push(new URL(r.request().url()).pathname)
    return r.fulfill({headers,body:'unavailable'})
  })
  await btn(p,'Автоматически').click()
  await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).until>Date.now(),expired)
  await p.locator('.current [data-voice=center]').waitFor()
  assert.deepEqual(refresh,['/api/search','/api/v2/search'])
  assert.equal(log.length,2)
  await p.close()
  console.log('PASS Spotify crossfade, alternate edition, word sync, role cache and failed refresh')
}
async function checkSingleCredit() {
  const p=await surface('player',1280,800,true,'words')
  const track={artist:'GSPD',title:'Никому не говори!',album:'MYЗЛО',duration:173.634,position:30}
  const record={id:1023685,artist:track.artist,title:track.title,duration:186}
  const text=['00:06.7','00:26.9','00:45.4','00:51.7','01:16.2','01:44.3','02:12.2','02:30.7','02:37']
    .map((time,i)=>'['+time+']<'+time+'>Test '+i).join('\n')
  await p.evaluate(async ({track,record,text})=>{
    const {artist,title,album,source='Spotify.exe'}=track
    const key='song:'+JSON.stringify([artist,title,album])
    const song={artist,title,album,duration:174,source}
    localStorage.setItem('lrclib:'+key,JSON.stringify({text,recording:record,source:'LRCLIB',priority:'words',duration:174,searchVersion:2,checkedAt:Date.now()}))
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([song,record,text,'',true,false])))
    const old='duet:5:'+Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
    const rows=[null,'right','right','left','left','left','right','right',null].map((side,i)=>
      [side && {side,name:i===3?'GSPD':undefined}])
    localStorage.setItem(old,JSON.stringify({result:{rows,multiple:false,source:'Проверенные партии'},until:Date.now()+86400000}))
  },{track,record,text})
  const calls=[]
  await p.route('https://lrclib.net/**',route=>{calls.push(route.request().url());return route.abort()})
  await setTrack(p,track)
  await btn(p,'Включить поиск').click()
  await p.locator('.current [data-voice=right]').waitFor()
  await btn(p,'Настройки плеера').click()
  await btn(p,'Duet Mode').click()
  await p.getByRole('switch',{name:'Имена при смене партии'}).click()
  await p.keyboard.press('Escape')
  for (const [position,index,side,label] of [[30,1,'right','DEAD BLONDE'],[52,3,'right','DEAD BLONDE'],[105,5,'left','GSPD'],[134,6,'right','DEAD BLONDE'],[52,3,'right','DEAD BLONDE']]) {
    await setTrack(p,{...track,position})
    await p.locator('.current [data-voice='+side+'] .singing').filter({hasText:'Test '+index}).waitFor()
    assert.equal(await p.locator('.current .vocal-name').textContent(),label)
  }
  assert.deepEqual(calls,[])
  await p.close()
  console.log('PASS GSPD, corrected cached role, verse labels, seek and offline reuse')
}
async function checkTranslations() {
  const p=await surface('player',1280,800,true,'words')
  const sent=[]
  let release
  const pending=new Promise(resolve=>{release=resolve})
  const translations={'Blue umbrella':'Синий зонт','Open the box':'Открой коробку','Вода':'Water','Свет':'Light'}
  await p.route('https://translate.googleapis.com/**',async route=>{
    const params=new URL(route.request().url()).searchParams
    const lines=new URLSearchParams(route.request().postData()).getAll('q')
    sent.push([params.get('tl'),lines])
    await pending
    const json=lines.map(line=>params.get('sl')==='ru' ? translations[line] : [translations[line],'en'])
    await route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json})
  })
  const select=async name=>{
    await btn(p,'Настройки плеера').click()
    await btn(p,name).click()
    await p.keyboard.press('Escape')
  }
  const load=text=>p.getByLabel('Файл с текстом').setInputFiles({name:'mixed.lrc',mimeType:'text/plain',buffer:Buffer.from(text)})
  const translated=p.locator('.line-translation')
  const current=p.locator('.song-line.current')
  const row=p.locator('.song-line')
  await load('[00:02]Вода\n[00:10]Blue umbrella\n[00:19]\n[00:25]<00:25>Open <00:27>the box\n[00:31]Свет\n[00:39]Blue umbrella')
  await current.locator('.singing').waitFor()
  await p.evaluate(()=>document.fonts.ready)
  const size=el=>el.evaluate(n=>n.offsetHeight)
  const style=()=>current.locator('.line-content').evaluate(el=>{
    const s=getComputedStyle(el)
    return [s.fontFamily,s.fontWeight,s.fontSize,s.lineHeight,s.color,s.letterSpacing]
  })
  const base=await style(), same=await size(row.first()), original=await size(current)
  assert.equal(await translated.count(),0)
  assert.equal(sent.length,0)
  const request=p.waitForRequest('https://translate.googleapis.com/**')
  await select('Русский')
  await request
  await setTrack(p,{position:28})
  await p.waitForFunction(()=>document.querySelector('.singing')?.textContent==='the box')
  assert.equal(await translated.count(),0)
  release()
  await current.locator('.line-translation').waitFor()
  assert.deepEqual(sent,[['ru',['Blue umbrella','Open the box']]])
  assert.deepEqual(await translated.allTextContents(),['(Синий зонт)','(Открой коробку)','(Синий зонт)'])
  assert.deepEqual(await style(),base)
  assert.equal(await size(row.first()),same)
  assert.equal(await row.nth(2).locator('.line-translation').count(),0)
  assert(await current.locator('.line-translation').evaluate(el=>{
    const s=getComputedStyle(el), parent=getComputedStyle(el.parentElement)
    return el.lang==='ru' && s.display==='block' && s.color!==parent.color &&
      parseFloat(s.fontSize)<parseFloat(parent.fontSize) &&
      el.getBoundingClientRect().top>=el.previousElementSibling.getBoundingClientRect().bottom
  }))
  const centered=()=>p.locator('.verse').evaluate(el=>{
    const row=el.querySelector('.current')
    const fraction=el.closest('.full-lyrics') ? .5 : .46
    return Math.abs(row.offsetTop+row.offsetHeight/2-el.scrollTop-el.clientHeight*fraction)<2
  })
  assert(await centered())
  await btn(p,'Фулл текст').click()
  assert(await centered())
  await translated.last().click()
  assert.equal((await calls(p,'media_action')).at(-1).at,39)
  assert.equal(await current.locator('.line-translation').textContent(),'(Синий зонт)')
  await select('Английский')
  await p.locator('.line-translation[lang=en]').first().waitFor()
  assert.deepEqual(sent[1],['en',['Свет','Вода']])
  assert.deepEqual(await translated.allTextContents(),['(Water)','(Light)'])
  assert.equal(await current.locator('.line-translation').count(),0)
  await p.waitForFunction(()=>localStorage.getItem('mockTranslation')==='en')
  await p.reload()
  await translated.first().waitFor()
  assert.deepEqual(await translated.allTextContents(),['(Water)','(Light)'])
  await select('Русский')
  await current.locator('.line-translation').waitFor()
  assert.equal(sent.length,2)
  await select('Выключен')
  assert.equal(await translated.count(),0)
  assert.equal(await size(current),original)
  await load('[00:23]Open the box\n[00:23]Свет\n[00:32]Вода')
  await select('Русский')
  await current.locator('.line-translation').waitFor()
  assert.deepEqual(await current.locator('.simultaneous-line').allTextContents(),['Open the box(Открой коробку)','Свет'])
  await load('Blue umbrella\nВода')
  await p.locator('.plain .line-translation').waitFor()
  assert.equal(sent.length,2)
  await p.close()
  console.log('PASS translated lyrics, timing, word highlighting, appearance, seek, live switch, persistent cache and shared timestamps')
}

async function checkIntro() {
  const p=await surface('player',1366,768,true,null,true,true)
  const click=name=>btn(p,name).click()
  const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('mockMusic')||'{}'))
  const intro=p.locator('.music-intro')
  const check=async (page,index)=>{
    await p.locator('.music-intro[data-page="'+page+'"]').waitFor()
    assert.equal(await p.getByRole('progressbar').getAttribute('aria-valuenow'),String(index))
    assert.equal(await btn(p,'Назад').count(),index===1?0:1)
    assert.equal(await p.locator('.player-tools,.player-body,.idle-player,dialog').count(),0)
    assert.equal(await p.locator('.music-intro select,.music-intro [role=switch]').count(),0)
    if(index!==1)assert.equal((await saved()).onboarding,page)
    for (const [width,height] of [[320,568],[390,844],[640,400],[800,520],[1024,600],[1280,720],[1920,1080],[1366,768]]) {
      await p.setViewportSize({width,height})
      await p.evaluate(()=>document.fonts.ready)
      const bounds=await p.locator('.intro-scroll').evaluate(el=>[el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight])
      assert.deepEqual(bounds,[0,0],page+' at '+width+'×'+height+' overflow '+bounds)
    }
  }
  await check('welcome',1)
  assert.equal(await intro.evaluate(el=>el.getAnimations({subtree:true}).length),0)
  await p.keyboard.press('Enter')
  await check('service',2)
  assert.equal(await p.locator('.intro-source img').evaluateAll(nodes=>nodes.filter(i=>i.complete && i.naturalWidth).length),5)
  await click('Назад')
  await check('welcome',1)
  await btn(p,'Настроить плеер').tap()
  const services={spotify:'Spotify',yandex:'Яндекс Музыка',apple:'Apple Music',vk:'VK Музыка',youtube:'YouTube Music'}
  for(const [id,name] of Object.entries(services)){
    const launches=(await calls(p,'open_streaming_service')).length
    await click(name)
    await btn(p,'Открыть '+name).waitFor()
    assert.equal((await saved()).streamingService,id)
    assert.equal((await calls(p,'open_streaming_service')).length,launches)
    if(id==='spotify'){
      await check('listen',2)
      await p.keyboard.press('Escape')
      assert.equal((await calls(p,'plugin:window|close')).length,1)
      await p.reload()
      await check('listen',2)
      await p.evaluate(()=>{window.launchError=true})
      await click('Открыть '+name)
      await p.getByText(/Не удалось открыть сервис/).waitFor()
      await p.evaluate(()=>{window.launchError=false})
    }
    await click('Открыть '+name)
    await p.getByText(/Ждём начала/).waitFor()
    assert.deepEqual((await calls(p,'open_streaming_service')).at(-1),{service:id})
    await click('Назад')
    assert.equal(await btn(p,name).getAttribute('aria-pressed'),'true')
  }
  await click('Яндекс Музыка')
  await click('Продолжить без музыки')
  await check('lyrics',3)
  assert.equal(await p.locator('.sync-jacket svg').count(),1)
  assert.equal(await p.locator('.sync-example div').first().textContent(),'В окнах гаснет свет')
  await p.keyboard.press('ArrowRight')
  assert.equal((await saved()).lyricsPriority,'lines')
  await p.reload()
  assert(await p.getByRole('radio',{name:'По строкам'}).isChecked())
  await p.keyboard.press('Alt+ArrowLeft')
  await click('Продолжить без музыки')
  await p.keyboard.press('Enter')
  await p.locator('.intro-panel .vol-simple').waitFor()
  await check('style',4)
  await p.locator('.intro-panel .vol-simple input').press('ArrowDown')
  await click('Пауза')
  await click('Компактный')
  await click('Регулятор громкости')
  await p.locator('.vol-compact input').press('ArrowDown')
  await p.keyboard.press('Escape')
  assert.equal((await calls(p,'plugin:window|close')).length,0)
  assert.equal((await calls(p,'media_action')).length,0)
  assert.equal((await calls(p,'media_volume')).length,0)
  const slider=p.getByRole('slider',{name:'Прозрачность стекла'})
  await slider.press('End')
  assert.equal(await p.locator('.record-data').evaluate(e=>e.style.getPropertyValue('--panel-tint')),'0')
  await slider.press('ArrowLeft')
  await click('Продолжить')
  await check('ready',5)
  assert.deepEqual((await saved()).playerGlass,{transparency:99,blur:24,intensity:78})
  assert.equal((await saved()).volumeStyle,'compact')
  await click('Назад')
  await p.reload()
  await p.locator('.intro-panel .vol-compact').waitFor()
  assert.equal(await slider.inputValue(),'99')
  await click('Назад')
  assert(await p.getByRole('radio',{name:'По строкам'}).isChecked())
  await click('Продолжить')
  await click('Продолжить')
  await p.reload()
  await click('Начать слушать')
  await checkIdle(p)
  assert.equal((await saved()).onboarding,'done')
  await p.reload()
  await checkIdle(p)
  assert.equal(await intro.count(),0)
  const before=await saved()
  await click('Настройки плеера')
  await click('Повторить знакомство с VITRA')
  await click('Настроить плеер')
  assert.equal(await btn(p,'Яндекс Музыка').getAttribute('aria-pressed'),'true')
  await p.evaluate(async ()=>{
    window.art=await (await fetch('/sundown.png')).arrayBuffer()
    localStorage.setItem('song:'+JSON.stringify(['VITRA','На краю лета','Вода']),
      '[00:01]Начало\n[00:20]Тихий берег\n[00:24]\n[00:25]Свет за рекой\n[00:30]Свет за рекой')
  })
  await setTrack(p,{playing:false})
  await click('Яндекс Музыка')
  await btn(p,'Открыть Яндекс Музыка').waitFor()
  await p.evaluate(()=>{window.track.playing=true}) // poll without focus or another click
  await p.locator('[data-page=lyrics]').waitFor()
  assert(await p.getByRole('radio',{name:'По строкам'}).isChecked())
  const jacket=p.locator('.sync-jacket img')
  const excerpt=p.locator('.sync-example div')
  await p.waitForFunction(()=>document.querySelector('.sync-jacket img')?.naturalWidth>0)
  const sleeve=await jacket.getAttribute('src')
  assert.match(sleeve,/^blob:/)
  assert.deepEqual(await excerpt.allTextContents(),['Свет за рекой','Свет за рекой'])
  await setTrack(p,{playing:false,position:21})
  await p.getByText('Тихий берег').waitFor()
  assert.deepEqual(await excerpt.allTextContents(),['Тихий берег','Свет за рекой'])
  assert.equal(await jacket.getAttribute('src'),sleeve)
  if(process.env.VITRA_PREVIEWS)await p.locator('.sync-setup').screenshot({path:'.tools/intro-lyrics.png'})
  await p.evaluate(()=>{
    window.art=null
    localStorage.setItem('lrclib:song:'+JSON.stringify(['VITRA','Ещё трек','Вода']),
      JSON.stringify({source:'LRCLIB',text:'Тихо '.repeat(22)+'\nВторая строка'}))
  })
  await setTrack(p,{playing:true,title:'Ещё трек'})
  await p.getByText('Вторая строка').waitFor()
  assert.equal(await jacket.count(),0)
  await check('lyrics',3)
  await setTrack(p,{playing:true,title:'Без текста'})
  await p.getByText('Без текста',{exact:true}).waitFor()
  assert.deepEqual(await excerpt.allTextContents(),['Без текста','VITRA'])
  await click('Назад')
  await click('Яндекс Музыка')
  await p.locator('[data-page=lyrics]').waitFor()
  await click('Продолжить')
  await p.locator('.vol-compact').waitFor()
  assert.equal(await p.locator('.intro-demo').count(),0)
  assert.equal(await slider.inputValue(),'99')
  await p.evaluate(async ()=>{
    const canvas=new OffscreenCanvas(240,240)
    canvas.getContext('2d').fillRect(0,0,240,240)
    window.art=await (await canvas.convertToBlob()).arrayBuffer()
    window.track.title='Другой трек'
    window.dispatchEvent(new Event('focus'))
  })
  await p.waitForFunction(()=>document.querySelector('.intro-cover')?.naturalWidth===240)
  const art=await p.locator('.intro-cover').getAttribute('src')
  await p.emulateMedia({reducedMotion:'no-preference'})
  await click('Продолжить')
  await btn(p,'Начать слушать').waitFor()
  assert.equal(await p.locator('.intro-cover').getAttribute('src'),art)
  await click('Начать слушать')
  await intro.waitFor({state:'detached'})
  await p.locator('.sleeve img').waitFor()
  assert.equal(await p.locator('.sleeve img').getAttribute('src'),art)
  assert.deepEqual(await saved(),before)
  assert.equal(await p.locator('.sync-setup,.leave-example').count(),0)
  assert.equal((await calls(p,'open_streaming_service')).length,0)
  assert.equal(requests.length+manualRequests.length+artRequests.length,0)
  await p.close()

  const skip=await surface('player',1024,600,true,null,false,true)
  await btn(skip,'Пропустить').click()
  await checkIdle(skip) // a paused session is not playback
  await setTrack(skip,{playing:true})
  await btn(skip,'Пауза').waitFor()
  assert.equal(await skip.locator('.sync-setup,.music-intro').count(),0)
  await skip.reload()
  await btn(skip,'Воспроизвести').waitFor()
  assert.equal(await skip.locator('.sync-setup,.music-intro').count(),0)
  assert.equal((await calls(skip,'open_streaming_service')).length,0)
  await skip.close()
  // Resuming directly on step 3 must also work with the track paused.
  const online=await surface('player',1024,600,true,'lines',false,true)
  await btn(online,'Настроить плеер').click()
  await btn(online,'Spotify').click()
  await btn(online,'Продолжить без музыки').click()
  await online.getByText('В окнах гаснет свет').waitFor()
  await online.evaluate(()=>localStorage.setItem('mockMusic',JSON.stringify({onboarding:'lyrics',onlineLyrics:true})))
  await online.reload()
  await online.locator('[data-page=lyrics]').waitFor()
  await online.getByText('Третья строка').waitFor()
  assert.deepEqual(await online.locator('.sync-example div').allTextContents(),['Третья строка','Четвёртая строка'])
  assert(requests.length>0)
  await online.close()
  requests.length=0
  console.log('PASS music intro, five explicit launches, resume, back, skip, replay, silent and active playback, real cover')
}
async function checkDesktopGlass() {
  for(const id of ['memory','network','notes','clock']){
    const page=await surface(id,300,164)
    const patch=changes=>page.evaluate(({id,changes})=>window.patch({id,changes}),{id,changes})
    await patch({x:0,y:0,w:300,h:164,blur:0,glass:100,transparency:100,panel:true})
    await page.waitForFunction(()=>document.querySelector('.mini-source')?.naturalWidth===300 &&
      document.querySelector('.mini-bevel feImage')?.hasAttribute('href'))
    const compare=async (css,prism=false)=>{
      const snap=()=>page.screenshot({omitBackground:true,animations:'disabled'})
      const bent=await snap()
      const override=await page.addStyleTag({content:css})
      const flat=await snap()
      await override.evaluate(el=>el.remove())
      const changes=await page.evaluate(async ({images,prism})=>{
        const ctx=new OffscreenCanvas(300,164).getContext('2d')
        const [a,b]=await Promise.all(images.map(async bytes=>{
          ctx.drawImage(await createImageBitmap(new Blob([new Uint8Array(bytes)])),0,0)
          const pixels=ctx.getImageData(0,0,300,164).data
          ctx.clearRect(0,0,300,164)
          return pixels
        }))
        let changed=0
        for(let i=0;i<a.length;i+=4){
          const x=i/4%300
          if((prism || x<15 || x>=285) && a[i+3]>100 && Math.abs(a[i+1]-b[i+1])>60) changed++
        }
        return changed
      },{images:[Array.from(bent),Array.from(flat)],prism})
      assert(changes>100,id+' displaced pixels: '+changes)
    }
    await compare('.mini-bevel {backdrop-filter:none!important}')
    const old=await page.locator('.mini-source').getAttribute('src')
    await page.evaluate(()=>window.refreshWallpaper())
    await page.waitForFunction(old=>document.querySelector('.mini-source')?.src!==old,old)
    await patch({glass:0})
    await page.locator('.mini-backdrop').waitFor({state:'detached'})
    if(id==='clock'){
      await patch({face:'Prism',prismBlur:0,prismRim:100,prismTransparency:100})
      await page.locator('.prism-lens .wall-sample').waitFor()
      await compare('.prism-lens {filter:none!important}',true)
      await patch({prismRim:0})
      await page.locator('.prism-lens').waitFor({state:'detached'})
    }
    await page.close()
  }
  console.log('PASS desktop glass, zero blur, clear panels, updated wallpaper and Prism contours')
}
async function checkMiniGlass(driver, webgl) {
  const page=await surface('music',409,165,true,'lines',false,false,driver)
  await page.waitForFunction(()=>document.querySelector('.mini-source')?.naturalWidth===409, null, {timeout:25000})
  await page.evaluate(()=>window.patch({id:'music',changes:{x:0,y:0}}))
  const measure=async (blur,glass,transparency=92)=>{
    await page.evaluate(changes=>window.patch({id:'music',changes}),{blur,glass,transparency})
    await page.waitForFunction(blur=>document.querySelector('.mini-glass').style.getPropertyValue('--glass-card-blur')===blur+'px',blur)
    if(webgl) await page.locator('.mini-glass[data-glass-ready]').waitFor()
    await page.waitForTimeout(350)
    const bytes=await page.screenshot({omitBackground:true})
    return page.evaluate(async data=>{
      const bitmap=await createImageBitmap(new Blob([new Uint8Array(data)],{type:'image/png'}))
      const ctx=new OffscreenCanvas(bitmap.width,bitmap.height).getContext('2d')
      ctx.drawImage(bitmap,0,0)
      const row=(x,y,n)=>Array.from(ctx.getImageData(x,y,n,1).data).filter((_,i)=>i%4===1)
      const values=row(180,14,192)
      const mean=values.reduce((a,b)=>a+b)/values.length
      const alpha=(x,y)=>ctx.getImageData(x,y,1,1).data[3]
      return {mean,range:Math.max(...values)-Math.min(...values),edge:row(3,58,10),
        rim:[[5,80],[403,80],[204,5],[204,159],[13,13]].map(([x,y])=>alpha(x,y)),
        centre:alpha(300,72)}
    },Array.from(bytes))
  }
  const sharp=await measure(1,0), bent=await measure(1,100), frosted=await measure(16,100)
  const clear=await measure(28,100,100)
  console.log('Mini-player',webgl?'WebGL2':'CSS','stripe ranges',sharp.range,bent.range,frosted.range,clear.range)
  assert(sharp.range>110 && frosted.range<sharp.range*.36 && clear.range<sharp.range*.36)
  assert(Math.abs(frosted.mean-sharp.mean)<35)
  assert(bent.edge.some((v,i)=>Math.abs(v-sharp.edge[i])>50))
  // Keep the wallpaper visible in the reference shot even with the lens off.
  const mask=await page.addStyleTag({content:'.mini-backdrop {--gloss:1!important}'})
  const flat=await measure(0,0,100)
  await mask.evaluate(el=>el.remove())
  const lens=await measure(0,100,100)
  assert(lens.edge.some((v,i)=>Math.abs(v-flat.edge[i])>70))
  assert(lens.rim.every(a=>a>230) && lens.centre===0,JSON.stringify(lens))
  assert.equal((await measure(0,0,100)).rim[0],0)
  for(const transparency of [90,100]){
    await page.evaluate(transparency=>window.patch({id:'music',changes:{transparency}}),transparency)
    await page.waitForFunction(t=>Number(getComputedStyle(document.querySelector('.mini-backdrop')).getPropertyValue('--shade'))===1-t/100,transparency)
    for(const selector of ['.mini-info strong','.mini-info > span','.transport button']){
      assert.equal(await page.locator(selector).first().evaluate(el=>getComputedStyle(el).color),'rgb(255, 255, 255)')
    }
  }
  await page.emulateMedia({contrast:'more'})
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('.mini-glass')).display==='none')
  await page.close()
}
async function artworkScenarios() {
  if(!process.env.VITRA_ARTWORK_NEW_ONLY) {
    const ya=await surface('player',1920,1080)
    await ya.locator('.vol-simple input:enabled').waitFor()
    const yandexTrack = () => ya.evaluate(async color=>{
      const canvas=new OffscreenCanvas(150,150)
      const ctx=canvas.getContext('2d')
      ctx.fillStyle=color
      ctx.fillRect(0,0,150,150)
      window.art=await (await canvas.convertToBlob()).arrayBuffer()
      Object.assign(window.track,{source:'ru.yandex.desktop.music',artist:'VITRA, Гость',album:'Яндекс Музыка',duration:108})
      window.dispatchEvent(new Event('focus'))
    },artColor)
    await yandexTrack()
    await ya.locator('.source-name').filter({hasText:'Яндекс Музыка'}).waitFor()
    await ya.locator('.vol-simple input:enabled').press('ArrowLeft')
    await ya.waitForFunction(()=>window.volume.level===67)
    assert.equal((await calls(ya,'media_volume')).at(-1).source,'ru.yandex.desktop.music')
    await btn(ya,'Найти HD').click()
    await ya.getByText('Windows · 150 × 150').waitFor()
    const size=await ya.locator('.sleeve').boundingBox()
    assert(size.width>400)
    assert.equal(artRequests.length,0)
    appleUnavailable=true
    await ya.getByRole('switch',{name:'Крупные обложки из сети'}).click()
    await ya.waitForFunction(()=>window.calls.filter(c=>c.method==='deezer_covers').length===3,null,{timeout:15000})
    appleUnavailable=false
    await ya.getByText('iTunes · 1200 × 1200').waitFor({timeout:15000})
    assert.equal((await ya.locator('.sleeve').boundingBox()).width,size.width)
    await btn(ya,'Закрыть обложку').click()
    assert.equal(await btn(ya,'Найти HD').count(),0)
    const coverURL = () => ya.locator('.sleeve img').getAttribute('src')
    const hdURL = await coverURL()
    await ya.evaluate(()=>{
      window.track.albumArtist='VITRA'
      window.dispatchEvent(new Event('focus'))
    })
    await ya.waitForTimeout(1100)
    assert.equal(await coverURL(),hdURL)
    const beforeReload = artRequests.length
    await ya.reload()
    await ya.locator('.vol-simple input:enabled').waitFor()
    await yandexTrack()
    await ya.evaluate(()=>window.patch({id:'music',changes:{onlineArt:true}}))
    await ya.waitForFunction(()=>document.querySelector('.sleeve img')?.naturalWidth===1200)
    await ya.waitForTimeout(1100)
    assert.equal(artRequests.length,beforeReload)
    await ya.close()
    artRequests.length=0
    console.log('PASS Yandex volume, opt-in, three retries, stable HD on credit updates and disk cache after reload')
    const yandexFallback=await surface('player',1280,720)
    await yandexFallback.locator('.vol-simple input:enabled').waitFor()
    await yandexFallback.evaluate(async color=>{
      const canvas=new OffscreenCanvas(150,150)
      const ctx=canvas.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,150,150)
      window.art=await (await canvas.convertToBlob()).arrayBuffer()
      Object.assign(window.track,{source:'ru.yandex.desktop.music',artist:'VITRA, Гость',album:'Яндекс Музыка',duration:108,trackId:'yandex-fallback'})
      window.deezerRows=[
        {artist:'VITRA',title:window.track.title,album:'Wrong album',duration:108,hash:'c'.repeat(32)},
        {artist:'VITRA',title:window.track.title,album:'Вода',duration:108,hash:'a'.repeat(32)}
      ]
      window.dispatchEvent(new Event('focus'))
    },artColor)
    appleUnavailable=true; deezerColor=artColor; deezerWrongColor='#00ffff'
    await btn(yandexFallback,'Найти HD').click()
    await yandexFallback.getByRole('switch',{name:'Крупные обложки из сети'}).click()
    await yandexFallback.getByText('Deezer · 1200 × 1200').waitFor({timeout:20000})
    const paths=artRequests.filter(url=>url.hostname==='cdn-images.dzcdn.net').map(url=>url.pathname)
    assert(paths.some(path=>path.includes('/'+'a'.repeat(32)+'/')))
    const sampled=await yandexFallback.locator('.sleeve img').evaluate(img=>{
      const c=document.createElement('canvas');c.width=c.height=1
      const ctx=c.getContext('2d');ctx.drawImage(img,0,0,1,1)
      return Array.from(ctx.getImageData(0,0,1,1).data.slice(0,3))
    })
    assert.deepEqual(sampled,[137,48,81],'reject visually wrong fallback despite service-name placeholder')
    await yandexFallback.getByLabel('Файл обложки').setInputFiles('public/sundown.png')
    await yandexFallback.getByText(/^Свой файл ·/).waitFor()
    await yandexFallback.reload()
    await yandexFallback.locator('.vol-simple input:enabled').waitFor()
    await yandexFallback.evaluate(()=>{
      Object.assign(window.track,{source:'ru.yandex.desktop.music',artist:'VITRA, Гость',album:'Яндекс Музыка',duration:108,trackId:'yandex-fallback'})
      window.dispatchEvent(new Event('focus'))
    })
    await btn(yandexFallback,'Настройки плеера').click()
    await btn(yandexFallback,'Обложка трека').click()
    await yandexFallback.getByText(/^Свой файл ·/).waitFor()
    await yandexFallback.close()
    appleUnavailable=false;deezerColor='#ffffff';deezerWrongColor='';artRequests.length=0
    console.log('PASS Yandex service-name placeholder and Cyrillic metadata, iTunes unavailable -> Deezer, wrong art rejected, manual cover survives reload')
    if(process.env.VITRA_YANDEX_ONLY) return

    const promo=await surface('player',1280,720)
    catalogDuration=96
    artColor=deezerColor='#ffffff'
    await promo.locator('.vol-simple input:enabled').waitFor()
    await promo.evaluate(async ()=>{
      const canvas=new OffscreenCanvas(1500,1500)
      const ctx=canvas.getContext('2d')
      ctx.fillStyle='#000000'
      ctx.fillRect(0,0,1500,1500)
      window.art=await (await canvas.convertToBlob()).arrayBuffer()
      window.track.trackId='spotify-promo'
      window.dispatchEvent(new Event('focus'))
    })
    await btn(promo,'Настройки плеера').click()
    await btn(promo,'Обложка трека').click()
    await promo.getByText('Windows · 1500 × 1500').waitFor()
    await promo.getByRole('switch',{name:'Крупные обложки из сети'}).click()
    await promo.getByText('Deezer · 1200 × 1200').waitFor()
    assert.equal((await calls(promo,'deezer_covers')).length,1)
    await promo.close()
    artColor='#893051'
    catalogDuration=108
    artRequests.length=0
    console.log('PASS Spotify promo frame replaced by two matching catalogs, despite larger local resolution')

    const a = await surface('player',1920,1080)
    await a.locator('.record-label strong').filter({hasText:'На краю лета'}).waitFor()
    await a.evaluate(async color=>{
      async function png(size) {
        const canvas=new OffscreenCanvas(size,size)
        const ctx=canvas.getContext('2d')
        ctx.fillStyle=color
        ctx.fillRect(0,0,size,size)
        return (await canvas.convertToBlob()).arrayBuffer()
      }
      window.art=await png(300)
      window.arts=[window.art,await png(800)]
      window.track.source='Test'
      window.dispatchEvent(new Event('focus'))
    },artColor)
    await a.waitForFunction(()=>document.querySelector('.sleeve img')?.naturalWidth===300)
    const sleeveWidth=(await a.locator('.sleeve').boundingBox()).width
    assert(sleeveWidth>400)
    const normalPanel=await a.locator('.playback-glass').boundingBox()
    await a.waitForFunction(()=>document.querySelector('.sleeve img')?.naturalWidth===800)
    assert.equal((await a.locator('.sleeve').boundingBox()).width,sleeveWidth)
    assert.equal(artRequests.length,0)
    await a.evaluate(()=>{window.track.source='Test2';window.dispatchEvent(new Event('focus'))})
    await a.waitForFunction(()=>document.querySelector('.sleeve img')?.naturalWidth===300)
    await a.locator('.position button').click()
    assert.equal(await a.locator('.position button').textContent(),'1:36')
    await a.locator('.position input').hover()
    await a.locator('.position output').waitFor()
    await btn(a,'Настройки плеера').click()
    const hd = a.getByRole('switch',{name:'Крупные обложки из сети'})
    assert.equal(await a.locator('.text-menu').getByRole('switch',{name:'Крупные обложки из сети'}).count(),1)
    await hd.click()
    await a.getByText('iTunes · 1200 × 1200').waitFor()
    const hdPanel=await a.locator('.playback-glass').boundingBox()
    assert.equal(normalPanel.width,hdPanel.width)
    assert.equal(normalPanel.height,hdPanel.height)
    assert.equal((await calls(a,'deezer_covers')).length,0)
    assert.equal(artRequests[0].searchParams.get('term'),'VITRA На краю лета')
    assert.equal(artRequests[1].pathname,'/image/thumb/album/1200x1200bb.jpg')
    await hd.click()
    await a.getByText('Windows · 300 × 300').waitFor()
    artColor='#ffffff'
    await setTrack(a,{source:'Test2',trackId:'uncached'})
    await hd.click()
    await a.getByText(/другая обложка/).waitFor()
    assert.equal(await a.locator('.sleeve img').evaluate(i=>i.naturalWidth),300)
    assert.deepEqual(await calls(a,'deezer_covers'),[{term:'VITRA На краю лета'}])
    assert.equal(artRequests.at(-1).pathname,'/images/cover/'+'a'.repeat(32)+'/1200x1200-000000-100-0-0.jpg')
    await hd.click()
    await a.getByText('Windows · 300 × 300').waitFor()
    appleUnavailable=true
    deezerColor='#893051'
    await hd.click()
    await a.getByText('Deezer · 1200 × 1200').waitFor()
    assert.deepEqual(artRequests.slice(-3,-1).map(url=>url.searchParams.get('country')),['ru','us'])
    assert.equal(await a.locator('.sleeve img').evaluate(i=>i.naturalWidth),1200)
    assert.equal((await a.locator('.playback-glass').boundingBox()).width,normalPanel.width)
    console.log('PASS fixed panel size, regional iTunes, Deezer fallback and rejection of wrong covers')
    await hd.click()
    await btn(a,'Обложка трека').click()
    assert.equal(await hd.count(),1)
    await a.getByLabel('Файл обложки').setInputFiles('public/sundown.png')
    await a.getByText(/^Свой файл ·/).waitFor()
    await a.reload()
    await btn(a,'Настройки плеера').click()
    await btn(a,'Обложка трека').click()
    await a.getByText(/^Свой файл ·/).waitFor()
    await btn(a,'Сбросить').click()
    await a.getByText('Иллюстрация VITRA').waitFor()
    await a.keyboard.press('Escape')
    assert.equal((await calls(a,'plugin:window|close')).length,0)
    await btn(a,'Настройки плеера').click()
    const leave=btn(a,'Выйти из полноэкранного режима')
    assert.equal(await a.locator('[role="toolbar"] .exit-fullscreen').count(),0)
    await btn(a,'Стекло панели').click()
    await a.getByRole('slider',{name:'Прозрачность'}).press('End')
    await a.getByRole('slider',{name:'Размытие'}).press('Home')
    await a.getByRole('slider',{name:'Интенсивность стекла'}).press('Home')
    await a.waitForTimeout(140)
    const savedGlass=(await calls(a,'change')).at(-1)
    assert.equal(savedGlass.id,'music')
    assert.deepEqual(savedGlass.changes,{playerGlass:{transparency:100,blur:0,intensity:0}})
    await btn(a,'Сбросить оформление').click()
    await a.waitForTimeout(140)
    assert.deepEqual((await calls(a,'change')).at(-1).changes.playerGlass,{transparency:44,blur:24,intensity:78})
    await a.keyboard.press('Escape')
    await btn(a,'Стекло панели').waitFor()
    const panelStyle=await a.locator('.record-data').getAttribute('style')
    const islandStyle=await a.locator('.playback').getAttribute('style')
    await btn(a,'Островок').click()
    const surfaceSlider=label=>a.getByRole('slider',{name:label})
    for(const key of ['Home','End']) {
      for (const label of ['Матовость','Прозрачность','Блики']) await surfaceSlider(label).press(key)
      await a.waitForTimeout(140)
      const level=key==='Home'?0:100
      assert.deepEqual((await calls(a,'change')).at(-1).changes,{playerIsland:{matte:level,transparency:level,rim:level}})
      assert.equal(await a.locator('.record-data').getAttribute('style'),panelStyle)
      assert.equal(await a.locator('.transport').evaluate(el=>getComputedStyle(el,'::before').opacity),String(level/100))
    }
    await btn(a,'Сбросить оформление').click()
    await a.waitForTimeout(140)
    assert.deepEqual((await calls(a,'change')).at(-1).changes,{playerIsland:{matte:78,transparency:58,rim:42}})
    assert.equal(await a.locator('.playback').getAttribute('style'),islandStyle)
    await a.keyboard.press('Escape')
    await a.waitForFunction(()=>document.activeElement?.getAttribute('data-surface')==='island')
    assert.equal((await calls(a,'media_action')).length,0)
    console.log('PASS independent glass settings, keyboard, reset and back navigation')
    for(const [width,height] of [[1920,1080],[1280,720],[800,520],[390,844],[320,568]]) {
      await a.setViewportSize({width,height})
      const toolbar=await a.locator('.lyrics-tools').boundingBox()
      const exit=await leave.boundingBox()
      const settings=await a.locator('.text-menu').boundingBox()
      const source=await a.locator('.source-name').boundingBox()
      assert(exit.x>=toolbar.x+toolbar.width+7 && exit.x+exit.width<=width)
      assert(Math.abs(exit.y-toolbar.y)<2 && source.x+source.width<toolbar.x)
      assert(settings.x>=0 && settings.x+settings.width<=width && settings.y+settings.height<height)
      assert(await a.locator('.text-menu').evaluate(el=>el.clientWidth>=el.scrollWidth))
    }
    await leave.click()
    assert.equal((await calls(a,'plugin:window|close')).length,1)
    await a.close()
    console.log('PASS artwork retries, resolution, opt-in, edition matching, visual mismatch, import, persistence, reset, seek hint')

  }
  // Exercise the real compiled UI with only synthetic album covers. The large
  // promo card models the observed small inset artwork and footer, not any song.
  async function local(page,{id,color='#000000',size=1500,promo=false,queue,source='Spotify.exe',title='На краю лета'}={}) {
    await page.locator('.vol-simple input:enabled').waitFor()
    await page.evaluate(async ({id,color,size,promo,queue,source,title})=>{
      const canvas=new OffscreenCanvas(size,size)
      const ctx=canvas.getContext('2d')
      ctx.fillStyle=promo?'#451a29':color
      ctx.fillRect(0,0,size,size)
      if(promo){
        ctx.fillStyle=color
        ctx.fillRect(Math.round(size*.11),0,Math.round(size*.78),Math.round(size*.78))
        ctx.fillStyle='#fff'
        ctx.beginPath();ctx.arc(size*.34,size*.89,size*.043,0,Math.PI*2);ctx.fill()
        ctx.fillRect(size*.40,size*.86,size*.24,size*.06)
      }
      window.art=await (await canvas.convertToBlob()).arrayBuffer()
      Object.assign(window.track,{source,title,trackId:id,queue})
      window.dispatchEvent(new Event('focus'))
    },{id,color,size,promo,queue,source,title})
    await page.waitForFunction(size=>document.querySelector('.sleeve img')?.naturalWidth===size,size)
  }
  async function online(page,on=true) {
    await page.evaluate(on=>window.patch({id:'music',changes:{onlineArt:on}}),on)
  }
  const coverWidth = page => page.locator('.sleeve img').evaluate(i=>i.naturalWidth)
  const waitWidth = (page,width) => page.waitForFunction(width=>document.querySelector('.sleeve img')?.naturalWidth===width,width)
  const colorAtCenter = page => page.locator('.sleeve img').evaluate(img=>{
    const c=document.createElement('canvas');c.width=c.height=1
    const ctx=c.getContext('2d')
    ctx.drawImage(img,Math.floor(img.naturalWidth/2),Math.floor(img.naturalHeight/2),1,1,0,0,1,1)
    return Array.from(ctx.getImageData(0,0,1,1).data.slice(0,3))
  })

  appleUnavailable=false
  artColor=deezerColor='#ffffff'
  catalogDuration=96
  artRequests.length=0
  const framed=await surface('player',1280,720)
  await local(framed,{id:'framed',color:'#ffffff',promo:true})
  await framed.evaluate(()=>window.noDeezer=true)
  await online(framed)
  await waitWidth(framed,1200)
  assert.deepEqual(await colorAtCenter(framed),[255,255,255])
  await framed.close()
  console.log('PASS Spotify promotional frame with recognisable inset and independent catalog cover')

  artRequests.length=0
  const legitimate=await surface('player',1280,720)
  await local(legitimate,{id:'legitimate',color:'#4b294f'})
  // A single provider or conflicting provider pair must not replace a real
  // unrelated album cover, including high-resolution artwork.
  deezerColor='#12aa99'
  await online(legitimate)
  await legitimate.waitForFunction(()=>window.calls.some(c=>c.method==='deezer_covers'))
  await legitimate.waitForTimeout(500)
  assert.equal(await coverWidth(legitimate),1500)
  assert.deepEqual(await colorAtCenter(legitimate),[75,41,79])
  await legitimate.close()
  console.log('PASS preserve legitimate local artwork when independent catalogs disagree')

  const directQueue={current:{title:'На краю лета',artist:'VITRA',duration:96,image:'e'.repeat(40)},previous:[],next:[]}
  artRequests.length=0
  const direct=await surface('player',1280,720)
  await local(direct,{id:'direct',queue:directQueue})
  await online(direct)
  await waitWidth(direct,1200)
  await direct.waitForTimeout(600)
  assert(artRequests.some(u=>u.hostname==='i.scdn.co'&&u.pathname.endsWith('e'.repeat(40))))
  assert(!artRequests.some(u=>u.hostname==='itunes.apple.com'),'verified active provider must precede catalog search')
  await direct.close()
  console.log('PASS verified current Spotify artwork gets priority')

  artRequests.length=0
  deezerColor='#ffffff'
  const wrongQueue=await surface('player',1280,720)
  await local(wrongQueue,{id:'wrong-queue',queue:{...directQueue,current:{...directQueue.current,title:'Не тот трек'}}})
  await online(wrongQueue)
  await waitWidth(wrongQueue,1200)
  assert(!artRequests.some(u=>u.hostname==='i.scdn.co'&&u.pathname.endsWith('e'.repeat(40))))
  await wrongQueue.close()
  console.log('PASS mismatched active provider metadata is never trusted; catalogs still work')

  artRequests.length=0
  spotifyUnavailable=true
  const failedDirect=await surface('player',1280,720)
  await local(failedDirect,{id:'direct-fails',queue:directQueue})
  await online(failedDirect)
  await waitWidth(failedDirect,1200)
  assert(artRequests.some(u=>u.hostname==='i.scdn.co'))
  assert(artRequests.some(u=>u.hostname==='itunes.apple.com'))
  await failedDirect.close()
  spotifyUnavailable=false
  console.log('PASS active Spotify image unavailable; catalog fallback works')

  // Intentionally delay the first catalog response, switch to another song,
  // and ensure neither the previous cover nor a late response wins.
  artRequests.length=0
  appleImageDelay=2200
  artColor='#ffffff'
  const rapid=await surface('player',1280,720)
  await local(rapid,{id:'rapid-old',size:300,color:'#ffffff'})
  await online(rapid)
  for(let i=0;i<100&&!artRequests.some(u=>u.hostname==='is1-ssl.mzstatic.com');i++) await new Promise(r=>setTimeout(r,75))
  assert(artRequests.some(u=>u.hostname==='is1-ssl.mzstatic.com'),'first catalog request should be in flight')
  await local(rapid,{id:'rapid-new',size:420,color:'#124978',title:'Другой трек'})
  await online(rapid,false)
  await rapid.waitForTimeout(2500)
  assert.equal(await coverWidth(rapid),420)
  assert.deepEqual(await colorAtCenter(rapid),[18,73,120])
  await rapid.close()
  appleImageDelay=0
  artColor='#893051';catalogDuration=108;artRequests.length=0
  console.log('PASS rapidly changing track discards stale catalog response')


  // Exercise actual IndexedDB stores across cache migration and a network-offline
  // lookup. Custom artwork is a separate store and must survive cleanup.
  const cached=await surface('player',1280,720)
  await local(cached,{id:'cache-version-test',size:1500,color:'#4b294f'})
  const cacheState = async action=>cached.evaluate(async action=>{
    const manualKey=JSON.stringify(['VITRA','manual keep','album'])
    const currentKey=JSON.stringify(['Spotify.exe',JSON.stringify(['VITRA','На краю лета','Вода']),'cache-version-test',null,null])
    const stored = async (database,body)=>{
      const db=await new Promise((resolve,reject)=>{
        const req=indexedDB.open(database,1)
        req.onupgradeneeded=()=>{
          const table=req.result.createObjectStore('covers')
          if(database==='vitra-hd') table.createIndex('saved','saved')
        }
        req.onsuccess=()=>resolve(req.result)
        req.onerror=()=>reject(req.error)
      })
      try{
        return await new Promise((resolve,reject)=>{
          const tx=db.transaction('covers','readwrite')
          const result=body(tx.objectStore('covers'))
          tx.oncomplete=()=>resolve(result?.result)
          tx.onabort=()=>reject(tx.error)
        })
      }finally{db.close()}
    }
    const now=Date.now()
    const picture=async(size,color)=>{
      const c=new OffscreenCanvas(size,size);const ctx=c.getContext('2d')
      ctx.fillStyle=color;ctx.fillRect(0,0,size,size);return c.convertToBlob()
    }
    if(action==='seed-old'){
      const blob=await picture(900,'#ff1111')
      await stored('vitra-hd',table=>table.put({blob,origin:'iTunes',saved:now},currentKey))
      const manual=await picture(30,'#12aa99')
      await stored('vitra-art',table=>table.put(manual,manualKey))
    }
    if(action==='seed-expired'){
      const blob=await picture(900,'#ff1111')
      await stored('vitra-hd',table=>table.put({blob,origin:'iTunes',version:2,created:now-91*86400000,saved:now,corroborated:true},currentKey))
    }
    if(action==='seed-good'){
      const blob=await picture(1200,'#ffffff')
      await stored('vitra-hd',table=>table.put({blob,origin:'iTunes',version:2,created:now-100,saved:now-100,corroborated:true},currentKey))
    }
    const auto=await stored('vitra-hd',table=>table.get(currentKey))
    const manual=await stored('vitra-art',table=>table.get(manualKey))
    return {auto:auto&&{version:auto.version,created:auto.created,saved:auto.saved},manual:manual?.size||0}
  },action)
  await cached.evaluate(()=>window.noDeezer=true)
  appleUnavailable=true
  await cacheState('seed-old')
  await online(cached)
  for(let i=0;i<30&&(await cacheState('read')).auto;i++)await new Promise(r=>setTimeout(r,100))
  const migrated=await cacheState('read')
  assert.equal(migrated.auto,undefined,'version 1 automatic artwork invalidated')
  assert(migrated.manual>0,'manual artwork retained during migration')
  await online(cached,false)
  await waitWidth(cached,1500)
  await cacheState('seed-expired')
  await online(cached)
  for(let i=0;i<30&&(await cacheState('read')).auto;i++)await new Promise(r=>setTimeout(r,100))
  assert.equal((await cacheState('read')).auto,undefined,'expired artwork removed on read')
  await online(cached,false)
  await waitWidth(cached,1500)
  const before=await cacheState('seed-good')
  artRequests.length=0
  await cached.context().setOffline(true)
  await online(cached)
  await waitWidth(cached,1200)
  const retained=await cacheState('read')
  assert.equal(retained.auto.version,2)
  assert(retained.auto.saved>=before.auto.saved,'last access timestamp refreshed')
  assert(retained.manual>0)
  await cached.waitForTimeout(1000)
  assert.equal(artRequests.length,0,'valid verified cached art requires no catalog request')
  await cached.context().setOffline(false)
  await cached.close()
  appleUnavailable=false
  artRequests.length=0
  console.log('PASS IndexedDB cache migration, expiry, manual preservation, offline cached cover and last access')
}

if(process.env.VITRA_DUET_ANNOTATION_ONLY) {
  try { await checkAlternateAnnotationSearch(); assert.deepEqual(errors,[]) } finally { await browser.close() }
} else if(process.env.VITRA_SPOTIFY_CATALOG_ONLY) {
  try { await checkSpotifyCatalogLyrics(); assert.deepEqual(errors,[]) } finally { await browser.close() }
} else if(process.env.VITRA_DUET_CONFLICT_ONLY) {
  try { await checkDuetStaleConflict(); assert.deepEqual(errors,[]) } finally { await browser.close() }
} else if(process.env.VITRA_MUSICBRAINZ_ONLY) {
  try { await checkMusicBrainzDuet(); assert.deepEqual(errors,[]) } finally { await browser.close() }
} else if(process.env.VITRA_DUET_DIAG_ONLY) {
  try { await checkDuetDurationGap(); assert.deepEqual(errors,[]) } finally { await browser.close() }
} else if(process.env.VITRA_DUET_ONLY) {
  try { await checkAlternateAnnotationSearch(); await checkSpotifyCatalogLyrics(); await checkMusicBrainzDuet(); await checkDuetStaleConflict(); await checkDuetDurationGap(); await checkDuet(); await checkDuetEditor(); await checkUnmarkedEditor(); await checkSpotifyDuet(); await checkDuetNetwork(); await checkCompanionSearch(); await checkSingleCredit(); assert.deepEqual(errors,[]) } finally { await browser.close() }
} else if(process.env.VITRA_QUEUE_HISTORY_MORPH_ONLY) {
  try { await checkChangingHistoryMorph(); assert.deepEqual(errors,[]) } finally { await browser.close() }
} else if(process.env.VITRA_EMPTY_QUEUE_ONLY) {
  try { await checkEmptyQueueHistory(); await checkChangingHistoryMorph(); await checkYandexQueue(); await checkPlaylist(); await checkTrackSelection(); assert.deepEqual(errors,[]) } finally { await browser.close() }
} else if(process.env.VITRA_YANDEX_QUEUE_ONLY) {
  try { await checkYandexQueue(); await checkPlaylist(); await checkTrackSelection(); assert.deepEqual(errors,[]) } finally { await browser.close() }
} else if(process.env.VITRA_SETTINGS_MORPH_ONLY) {
  const gpu=process.env.VITRA_MORPH_FLASH_WEBGL ? await launch(['--enable-unsafe-swiftshader']) : null
  try { await checkSettingsMorphFlash(gpu ?? browser); assert.deepEqual(errors,[]) }
  finally { if(gpu) await gpu.close(); await browser.close() }
} else if(process.env.VITRA_MORPH_FLASH_ONLY) {
  const gpu=process.env.VITRA_MORPH_FLASH_WEBGL ? await launch(['--enable-unsafe-swiftshader']) : null
  try { await checkMorphFlash(gpu ?? browser); assert.deepEqual(errors,[]) }
  finally { if(gpu) await gpu.close(); await browser.close() }
} else if(process.env.VITRA_ARTWORK_ONLY || process.env.VITRA_YANDEX_ONLY || process.env.VITRA_ARTWORK_NEW_ONLY) {
  try { await artworkScenarios(); assert.deepEqual(errors,[]) } finally { await browser.close() }
} else try {
  await checkPlaylist()
  await checkYandexQueue()
  await checkEmptyQueueHistory()
  await checkChangingHistoryMorph()
  await checkTrackSelection()
  await checkPlaylistArtwork()
  await checkAlternateAnnotationSearch()
  await checkSpotifyCatalogLyrics()
  await checkMusicBrainzDuet()
  await checkDuetStaleConflict()
  await checkDuetDurationGap()
  await checkDuet()
  await checkDuetEditor()
  await checkUnmarkedEditor()
  await checkSpotifyDuet()
  await checkDuetNetwork()
  await checkCompanionSearch()
  await checkSingleCredit()
  await checkTranslations()
  await checkDesktopGlass()
  await checkMiniGlass(browser,false)
  const gpu=await launch(['--enable-unsafe-swiftshader'])
  try { await checkMiniGlass(gpu,true); await checkMorph(gpu,true); await checkMorphFlash(gpu); await checkSettingsMorphFlash(gpu) } finally { await gpu.close() }
  await checkMorph(browser,false)
  await checkMorphFlash()
  await checkSettingsMorphFlash()
  await checkIntro()
  const gallery=await surface('',1320,860,false)
  const pickFont=gallery.locator('.font select')
  assert.equal(await pickFont.inputValue(),'Manrope')
  await btn(gallery,'Плеер').click()
  assert.equal(await pickFont.inputValue(),'Rubik')
  assert.equal(await family(gallery,'.mini-info strong'),rubik)
  await pickFont.selectOption('Georgia')
  await gallery.reload()
  await btn(gallery,'Плеер').click()
  assert.equal(await family(gallery,'.mini-info strong'),georgia)
  await pickFont.selectOption({label:'Manrope'})
  await gallery.reload()
  await btn(gallery,'Плеер').click()
  assert.equal(await family(gallery,'.mini-info strong'),'"Manrope Variable", '+rubik)
  await btn(gallery,'Сбросить оформление').click()
  assert.equal(await pickFont.inputValue(),'Rubik')
  await gallery.evaluate(()=>{
    const settings=JSON.parse(localStorage.getItem('vitra'))
    settings.music.font='Manrope'
    localStorage.setItem('vitra',JSON.stringify(settings))
  })
  await gallery.reload()
  await btn(gallery,'Плеер').click()
  assert.equal(await pickFont.inputValue(),'Rubik')
  await gallery.close()
  console.log('PASS music font default, selection, persistence, reset and migration')
  const setup=await surface('player',1280,720,true,null,true)
  await checkIdle(setup)
  assert.equal(await family(setup,'.idle-player h2'),rubik)
  await setup.evaluate(()=>document.fonts.ready)
  for(const [width,height] of [[1440,900],[800,520],[390,844],[320,568],[1280,720]]){
    await setup.setViewportSize({width,height})
    const box=await setup.locator('.idle-player').boundingBox()
    const toolbar=await setup.locator('.lyrics-tools').boundingBox()
    assert(toolbar.x>=0 && toolbar.y+toolbar.height<box.y)
    assert(await setup.locator('.idle-player button').evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1))
    assert(Math.abs(box.x+box.width/2-width/2)<2 && Math.abs(box.y+box.height/2-height/2)<2)
    assert(box.y>60 && box.x>=0 && box.x+box.width<=width)
    if(process.env.VITRA_PREVIEWS)await setup.screenshot({path:'.tools/idle-'+width+'.png'})
  }
  const chooser=btn(setup,'Выберите стриминговый сервис')
  const launchService=btn(setup,'Включить стриминговый сервис')
  await changeFont(setup,'Georgia')
  assert.equal(await family(setup,'.idle-player button'),georgia)
  await chooser.press('Enter')
  await btn(setup,'Spotify').waitFor()
  assert.equal(await family(setup,'.service-picker p'),georgia)
  await checkGlass(setup)
  await setup.keyboard.press('Escape')
  await setup.locator('.service-picker').waitFor({state:'hidden'})
  assert(await chooser.evaluate(el=>document.activeElement===el))
  await chooser.tap()
  await btn(setup,'Яндекс Музыка').tap()
  await launchService.waitFor()
  await setup.waitForFunction(()=>localStorage.getItem('mockService')==='yandex')
  assert.equal((await calls(setup,'open_streaming_service')).length,0)
  await setup.reload()
  await launchService.click()
  assert.deepEqual(await calls(setup,'open_streaming_service'),[{service:'yandex'}])
  await btn(setup,'Настройки плеера').click()
  assert.equal(await setup.locator('#player-settings [data-liquid],#player-settings[data-liquid]').count(),0)
  await setup.getByRole('button',{name:/Стриминговый сервис/}).click()
  assert.equal(await btn(setup,'Яндекс Музыка').getAttribute('aria-pressed'),'true')
  await btn(setup,'Spotify').click()
  await setup.evaluate(()=>{window.launchError=true})
  await launchService.click()
  await setup.getByText(/Не удалось открыть сервис/).waitFor()
  await setup.evaluate(()=>{window.launchError=false})
  await launchService.click()
  assert.equal((await calls(setup,'open_streaming_service')).at(-1).service,'spotify')
  assert.equal(await setup.getByRole('alert').count(),0)
  if(process.env.VITRA_PREVIEWS)await setup.screenshot({path:'.tools/idle-selected.png'})
  console.log('PASS streaming service selection, persistence, keyboard, touch, launch and retry')
  await btn(setup,'Настройки плеера').click()
  await setup.locator('.text-menu').waitFor()
  await checkIdle(setup)
  await setup.keyboard.press('Escape')
  await setup.keyboard.press('f')
  await setup.keyboard.press('ArrowRight')
  await checkIdle(setup)
  await setTrack(setup,{})
  await btn(setup,'Настройки плеера').click()
  await setup.getByRole('button',{name:/Приоритет поиска/}).click()
  const dialog=setup.getByRole('dialog',{name:'Как подсвечивать текст?'})
  await dialog.waitFor()
  await changeFont(setup,'Georgia')
  assert.equal(await family(setup,'.sync-settings p'),georgia)
  assert.equal(await family(setup,'.sync-example span'),rubik)
  assert(await setup.getByRole('radio',{name:'По словам'}).isChecked())
  for (const [width,height] of [[1920,1080],[320,568],[390,844],[768,1024],[640,400],[800,480]]) {
    await setup.setViewportSize({width,height})
    assert(await dialog.evaluate(el=>el.scrollHeight<=el.clientHeight && el.scrollWidth<=el.clientWidth))
    const cover=await setup.locator('.sync-album').boundingBox()
    const title=await setup.locator('#sync-title').boundingBox()
    const box=await dialog.boundingBox()
    assert(box.width<=440 && box.height<height && cover.y+cover.height<title.y)
    assert(Math.abs(box.x+box.width/2-width/2)<1 && Math.abs(box.y+box.height/2-height/2)<1)
    assert.equal(await dialog.locator('.sync-example').evaluate(el=>getComputedStyle(el).fontFamily.split(',')[0]),'Rubik')
  }
  assert.equal(await dialog.evaluate(el=>el.getAnimations({subtree:true}).length),0)
  const lens=dialog.locator('[data-liquid=lens]')
  const left=await lens.boundingBox()
  await setup.keyboard.press('ArrowRight')
  assert(await setup.getByRole('radio',{name:'По строкам'}).isChecked())
  assert(Math.abs((await lens.boundingBox()).x-left.x-left.width)<1)
  assert.equal((await calls(setup,'media_action')).length,0)
  await setup.keyboard.press('Enter')
  await dialog.waitFor({state:'hidden'})
  await setup.waitForFunction(()=>localStorage.getItem('mockPriority')==='lines')
  await setup.reload()
  await checkIdle(setup)
  await setTrack(setup,{})
  await btn(setup,'Включить поиск').waitFor()
  assert.equal(await dialog.count(),0)
  assert.equal(requests.length+manualRequests.length,0)
  await btn(setup,'Настройки плеера').click()
  await setup.getByRole('button',{name:/Приоритет поиска/}).click()
  await setup.keyboard.press('ArrowLeft')
  await setup.keyboard.press('Escape')
  assert.equal(await setup.evaluate(()=>localStorage.getItem('mockPriority')),'lines')
  assert.equal((await calls(setup,'plugin:window|close')).length,0)
  await btn(setup,'Включить поиск').click()
  await setup.locator('.song-line.current').waitFor()
  assert.equal(manualRequests.length,0)
  await btn(setup,'Настройки плеера').click()
  await setup.getByRole('button',{name:/Приоритет поиска/}).click()
  await setup.emulateMedia({reducedMotion:'no-preference'})
  await setup.getByRole('radio',{name:'По словам'}).check()
  assert(await dialog.evaluate(el=>el.getAnimations({subtree:true}).some(a=>a.animationName==='sync-word')))
  await btn(setup,'Готово').click()
  await setup.locator('.song-line .singing').waitFor()
  assert.equal(await setup.evaluate(()=>localStorage.getItem('mockPriority')),'words')
  await setup.close()
  requests.length=manualRequests.length=0
  console.log('PASS manual priority dialog, keyboard, reduced motion, consent and cache upgrade')
  const v=await surface('player',1280,720)
  await btn(v,'Включить поиск').click()
  await v.locator('.song-line.current').waitFor()
  const volume=v.getByRole('slider',{name:'Громкость',exact:true})
  assert.equal(await volume.inputValue(),'68')
  await volume.press('ArrowLeft')
  await v.waitForFunction(()=>window.volume.level===67)
  await btn(v,'Выключить звук').click()
  await v.waitForFunction(()=>window.volume.muted)
  await btn(v,'Включить звук').click()
  await v.waitForFunction(()=>!window.volume.muted && window.volume.level===67)
  await volume.hover()
  await v.mouse.wheel(0,-120)
  await v.waitForFunction(()=>window.volume.level===69)
  // Mixer changes arrive without a focus event or a write back to Windows.
  const writes=(await calls(v,'media_volume')).length
  await v.evaluate(()=>{window.volume={level:18,muted:true}})
  await btn(v,'Включить звук').waitFor()
  assert.equal(await volume.inputValue(),'18')
  assert.equal(await v.locator('.volume-icon [data-on=true]').count(),0)
  assert.equal(await v.locator('.volume-control').evaluate(el=>el.getAnimations({subtree:true}).length),0)
  assert.equal((await calls(v,'media_volume')).length,writes)
  await v.emulateMedia({reducedMotion:'no-preference'})
  await v.locator('.music-stage,.player-body').evaluateAll(nodes=>
    Promise.all(nodes.flatMap(el=>el.getAnimations().map(anim=>anim.finished))))
  await v.evaluate(()=>{window.holdWrite=true})
  const row=await volume.boundingBox()
  const moveTo=percent=>v.mouse.move(row.x+row.width*percent/100,row.y+row.height/2)
  await moveTo(18)
  await v.mouse.down()
  await moveTo(39)
  await v.waitForFunction(()=>window.releaseWrite!==undefined)
  for (const percent of [75.4,109,-10,28.8,84.6]) {
    await moveTo(percent)
    const sample=await volume.evaluate(input=>{
      const box=input.getBoundingClientRect()
      const fill=input.parentElement.querySelector('.volume-fill')
      const thumb=input.parentElement.querySelector('.volume-thumb')
      return {value:input.valueAsNumber, end:fill.getBoundingClientRect().right-box.left,
        center:thumb.getBoundingClientRect().left-box.left, animations:fill.getAnimations().length}
    })
    const expected=Math.min(100,Math.max(0,percent))
    assert(Math.abs(sample.value-expected)<.1)
    assert(Math.abs(sample.end-row.width*expected/100)<.5)
    assert(Math.abs(sample.center-sample.end)<.1)
    assert.equal(sample.animations,0)
  }
  assert.equal((await calls(v,'media_volume')).length,writes+1)
  await v.mouse.up()
  assert.equal(await volume.inputValue(),'85')
  await v.evaluate(()=>window.releaseWrite())
  await v.waitForFunction(()=>window.volume.level===85 && !window.volume.muted)
  assert.equal((await calls(v,'media_volume')).length,writes+2)
  assert.equal(await v.locator('.volume-icon [data-on=true]').count(),3)
  // Check that a single transition is retargeted on rapid reversals, with
  // the existing SVG paths retained rather than a succession of new icons.
  const motion=await v.locator('.volume-control').evaluate(async el=>{
    const fill=el.querySelector('.volume-fill'), icon=el.querySelector('.volume-icon')
    const wave=icon.querySelector('path[data-on]')
    for (let i=0;i<36;i++) el.dispatchEvent(new WheelEvent('wheel',{deltaY:120,cancelable:true}))
    await new Promise(requestAnimationFrame)
    const down=fill.getAnimations().length
    for (let i=0;i<17;i++) el.dispatchEvent(new WheelEvent('wheel',{deltaY:-120,cancelable:true}))
    await new Promise(requestAnimationFrame)
    return [down,fill.getAnimations().length,icon.contains(wave),wave.isConnected]
  })
  assert.deepEqual(motion,[1,1,true,true])
  await v.waitForFunction(()=>window.volume.level===47)
  assert.equal(await v.locator('.volume-icon [data-on=true]').count(),2)
  await v.touchscreen.tap(row.x+.2*row.width,row.y+row.height/2)
  await v.waitForFunction(()=>window.volume.level===20)
  assert.equal(await v.locator('.volume-icon [data-on=true]').count(),1)
  await v.emulateMedia({reducedMotion:'reduce'})
  console.log('PASS volume sync, coalesced writes, sub-percent dragging, reversal, touch and speaker waves')
  await btn(v,'Настройки плеера').click()
  await btn(v,'Компактный').click()
  await v.keyboard.press('Escape')
  await v.waitForFunction(()=>window.calls.some(c=>c.method==='change' && c.args.changes.volumeStyle==='compact'))
  await btn(v,'Регулятор громкости').click()
  assert.equal(await volume.getAttribute('aria-orientation'),'vertical')
  assert.equal(await v.locator('.volume-pop[data-liquid=popup]').count(),1)
  assert.equal(await v.locator('.volume-slider [data-liquid],.transport [data-liquid],.verse [data-liquid]').count(),0)
  const col=await volume.boundingBox()
  await v.mouse.click(col.x+col.width/2,col.y+col.height*.76)
  await v.waitForFunction(()=>Math.abs(window.volume.level-24)<=1)
  await volume.press('ArrowUp')
  await v.waitForFunction(()=>window.volume.level>=25)
  await v.mouse.move(col.x+col.width/2,col.y+col.height*.75)
  await v.mouse.down()
  await v.mouse.move(col.x+col.width/2,col.y+col.height*.19)
  const fill=await v.locator('.volume-fill').boundingBox()
  assert(Math.abs(fill.y-col.y-col.height*.19)<1)
  await v.mouse.up()
  await v.waitForFunction(()=>window.volume.level===81)
  await v.keyboard.press('Escape')
  assert.equal(await volume.count(),0)
  await btn(v,'Фулл текст').click()
  await btn(v,'Регулятор громкости').click()
  assert.equal(await volume.getAttribute('aria-orientation'),'horizontal')
  await volume.press('End')
  await v.waitForFunction(()=>window.volume.level===100)
  await v.keyboard.press('Escape')
  assert.equal(await v.locator('.full-lyrics').count(),1)
  assert.equal((await calls(v,'media_action')).length,0)
  await btn(v,'Настройки плеера').click()
  await btn(v,'Простой').click()
  await v.keyboard.press('Escape')
  await btn(v,'Регулятор громкости').click()
  await v.locator('.volume-pop input').waitFor()
  await v.locator('.source-name').click()
  assert.equal(await volume.count(),0)
  await v.keyboard.press('Escape')
  await v.locator('.vol-simple input').waitFor()
  await v.evaluate(()=>{window.volume=null;window.dispatchEvent(new Event('focus'))})
  await v.waitForFunction(()=>document.querySelector('.vol-simple input').disabled)
  await v.close()
  requests.length=0
  console.log('PASS volume styles, application targeting, mute, keyboard, wheel, vertical input, full lyrics, missing session')
  const p = await surface('player',1440,900)
  await btn(p,'Включить поиск').waitFor()
  assert.equal(requests.length,0)
  await btn(p,'Включить поиск').click()
  await p.locator('.song-line.current').waitFor()
  assert.equal(requests.at(-1).get('artist_name'),'VITRA')
  assert.equal(requests.at(-1).get('track_name'),'На краю лета')
  assert.equal(await p.locator('.song-line.current').textContent(),'Третья строка')
  await p.evaluate(() => document.fonts.ready)
  for (const selector of ['.record-label strong','.record-label span','.position span','.song-line.current','.source-name']) {
    const font = await p.locator(selector).first().evaluate(el => {
      const {fontFamily,fontWeight} = getComputedStyle(el)
      return [fontFamily.split(',')[0],fontWeight,document.fonts.check('600 20px Rubik','Лето VITRA')]
    })
    assert.deepEqual(font,['Rubik','600',true])
  }
  const lyricStyles=()=>p.locator('.song-line.current').evaluate(el=>{
    const s=getComputedStyle(el)
    return [s.fontFamily,s.fontSize,s.fontWeight,s.lineHeight,s.letterSpacing,s.transition,s.animation,s.textShadow,s.transform]
  })
  const original=await lyricStyles()
  await changeFont(p,'Georgia')
  for (const selector of ['.record-label strong','.record-label span','.position button','.source-name','.full-lyrics-key span'])
    assert.equal(await family(p,selector),georgia)
  assert.deepEqual(await lyricStyles(),original)
  await btn(p,'Настройки плеера').click()
  assert.equal(await family(p,'.text-menu p'),georgia)
  await btn(p,'Стекло панели').click()
  assert.equal(await family(p,'.slider output'),georgia)
  await p.keyboard.press('Escape')
  await p.keyboard.press('Escape')
  await btn(p,'Фулл текст').click()
  assert.equal(await family(p,'.full-lyrics .record-label strong'),georgia)
  assert.equal(await family(p,'.full-lyrics .song-line.current'),rubik)
  const fullStyles=await lyricStyles()
  await changeFont(p,'Rubik')
  assert.deepEqual(await lyricStyles(),fullStyles)
  await btn(p,'Фулл текст').click()
  console.log('PASS live player font, control panel and unchanged lyrics in both layouts')
  await btn(p,'Текст песни').focus()
  await p.keyboard.press('ArrowRight')
  assert(await btn(p,'Настройки плеера').evaluate(el=>el===document.activeElement))
  assert.equal((await calls(p,'media_action')).length,0)
  await p.keyboard.press('Enter')
  await p.locator('.text-menu').waitFor()
  await p.keyboard.press('Escape')
  assert(await btn(p,'Настройки плеера').evaluate(el=>el===document.activeElement))
  await p.getByText('Четвёртая строка',{exact:true}).click()
  await p.waitForFunction(()=>document.querySelector('.song-line.current')?.textContent==='Четвёртая строка')
  assert.equal((await calls(p,'media_action')).at(-1).at,32)
  await p.keyboard.press('ArrowRight')
  assert.equal((await calls(p,'media_action')).at(-1).at,37)
  const fullBar = await p.getByRole('slider',{name:'Позиция трека'}).boundingBox()
  await p.mouse.click(fullBar.x+fullBar.width*.75,fullBar.y+fullBar.height/2)
  const seek = (await calls(p,'media_action')).at(-1)
  assert.equal(seek.action,'seek')
  assert(Math.abs(seek.at-72)<2)
  await btn(p,'Воспроизвести').click()
  await btn(p,'Пауза').waitFor()
  await btn(p,'Следующий трек').click()
  assert.equal((await calls(p,'media_action')).at(-1).action,'next')
  await btn(p,'Текст песни').tap()
  assert.equal(await p.locator('.song-line').count(),0)
  await btn(p,'Текст песни').click()
  await p.locator('.song-line.current').waitFor()
  await p.locator('.verse').hover()
  await p.mouse.wheel(0,200)
  await btn(p,'К текущей строке').click()
  await btn(p,'Настройки плеера').click()
  await btn(p,'Ускорить текст').click()
  await p.getByText('Сдвиг +0.2 с').waitFor()
  await p.keyboard.press('Escape')
  const input=p.locator('input[type=file]')
  await input.setInputFiles({name:'one.lrc',mimeType:'text/plain',buffer:Buffer.from('[00:31]Моя строка\n[00:56]Следующая')})
  await p.getByText('Моя строка').waitFor()
  await input.setInputFiles({name:'two.txt',mimeType:'text/plain',buffer:Buffer.from('Обычный текст')})
  await p.getByText('Текст без синхронизации').waitFor()
  await p.evaluate(()=>{window.track.can.seek=false;window.track.duration=0;window.dispatchEvent(new Event('focus'))})
  await p.waitForFunction(()=>document.querySelector('.position input').disabled)
  await input.setInputFiles({name:'three.lrc',mimeType:'text/plain',buffer:Buffer.from('[00:31]Моя строка')})
  await p.getByText('Источник не передаёт позицию трека').waitFor()
  await p.evaluate(()=>{window.track=null;window.dispatchEvent(new Event('focus'))})
  await p.getByText('Что послушаем?').waitFor()
  await btn(p,'Настройки плеера').click()
  await btn(p,'Пример без звука').click()
  await p.locator('.song-line.current').waitFor()
  await btn(p,'Выйти из примера').click()
  await p.getByText('Что послушаем?').waitFor()
  await p.keyboard.press('Escape')
  assert.equal((await calls(p,'plugin:window|close')).length,1)
  await p.close()
  console.log('PASS consent, timed lyrics, controls, import, idle, demo, Esc')
  const m = await surface('player',1440,900,true,'words')
  await btn(m,'Найти вручную').click()
  await m.getByRole('dialog').waitFor()
  assert.equal(await m.getByLabel('Песня',{exact:true}).inputValue(),record.trackName)
  assert.equal(await m.getByLabel('Исполнитель',{exact:true}).inputValue(),record.artistName)
  await m.keyboard.press('Escape')
  await m.getByRole('dialog').waitFor({state:'hidden'})
  assert.equal((await calls(m,'plugin:window|close')).length,0)
  assert.equal(manualRequests.length,0)
  await btn(m,'Найти вручную').click()
  await btn(m,'Найти').click()
  await m.getByText('По словам',{exact:true}).waitFor()
  assert.equal(manualRequests[0].searchParams.get('q'),'VITRA На краю лета')
  assert.equal(await m.locator('.picker-results button').count(),3)
  assert.equal(await m.locator('.picker-results [data-liquid=option]').count(),3)
  assert.equal(await m.locator('.lyrics-picker .liquid-optics').count(),1)
  for (const [width,height] of [[1440,900],[800,520],[390,844]]) {
    await m.setViewportSize({width,height})
    const bounds=await m.locator('.lyrics-picker').boundingBox()
    assert(bounds.x>=0 && bounds.y>=0 && bounds.x+bounds.width<=width+1 && bounds.y+bounds.height<=height+1)
    assert(await m.locator('.picker-body').evaluate(el=>el.scrollWidth<=el.clientWidth))
    if(process.env.VITRA_PREVIEWS)await m.screenshot({path:'.tools/picker-'+width+'.png'})
  }
  await m.setViewportSize({width:1440,height:900})
  await m.getByText('По словам',{exact:true}).click()
  await m.locator('.song-line.current .singing').waitFor()
  assert.equal(await m.locator('.singing').textContent(),'Синий ')
  assert.equal(await m.locator('.waiting').textContent(),'свет')
  await m.evaluate(()=>{window.track.position=28;window.dispatchEvent(new Event('focus'))})
  await m.waitForFunction(()=>document.querySelector('.singing')?.textContent==='свет')
  const count=manualRequests.length
  await m.reload()
  await m.locator('.singing').waitFor()
  assert.equal(manualRequests.length,count)
  await btn(m,'Настройки плеера').click()
  await btn(m,'Найти текст').click()
  assert(manualRequests.every(r=>r.hostname==='lrclib.net'))
  await btn(m,'Текст с lyrics.ovh').click()
  await m.getByText('Текст без синхронизации').waitFor()
  assert.equal(decodeURIComponent(manualRequests.at(-1).pathname),'/v1/VITRA/На краю лета')
  await btn(m,'Настройки плеера').click()
  await btn(m,'Сбросить выбор').click()
  await btn(m,'Включить поиск').waitFor()
  await btn(m,'Найти вручную').click()
  await m.getByLabel('Исполнитель',{exact:true}).fill('')
  await m.getByLabel('Песня',{exact:true}).fill('')
  assert(await btn(m,'Найти').isDisabled())
  assert(await btn(m,'Текст с lyrics.ovh').isDisabled())
  await m.getByLabel('Песня',{exact:true}).fill('Пусто')
  await m.keyboard.press('Enter')
  await m.getByText(/ничего не нашлось/).waitFor()
  await m.getByLabel('Песня',{exact:true}).fill('На краю лета')
  await btn(m,'Найти').click()
  await m.getByText('По словам',{exact:true}).waitFor()
  await m.getByLabel('Песня',{exact:true}).fill('Медленно')
  const sent=m.waitForRequest(r=>new URL(r.url()).searchParams.get('q')==='Медленно')
  await btn(m,'Найти').click()
  await sent
  await setTrack(m,null)
  await checkIdle(m)
  await m.emulateMedia({reducedMotion:'no-preference'})
  await m.evaluate(()=>{
    window.appearances=[]
    document.addEventListener('animationstart',e=>window.appearances.push(e.animationName))
    window.track={...window.sample,source:'YandexMusic.exe',artist:'Группа',title:'Новая песня',duration:123}
  })
  // The idle poll alone must restore the player, without focus or a user click.
  await btn(m,'Включить поиск').waitFor()
  await m.waitForFunction(()=>window.appearances.includes('track-in'))
  await m.waitForFunction(()=>getComputedStyle(document.querySelector('.atmosphere')).opacity==='1')
  await btn(m,'Воспроизвести').waitFor()
  await m.waitForFunction(()=>!document.querySelector('.player-body').getAnimations().length)
  assert.equal(await m.locator('.record-label strong').textContent(),'Новая песня')
  assert.equal(await m.locator('.song-line').count(),0)
  assert.equal(manualRequests.filter(r=>r.hostname==='api.lyrics.ovh').length,1)
  await btn(m,'Настройки плеера').click()
  await btn(m,'Найти текст').waitFor()
  await setTrack(m,{title:'  '})
  await checkIdle(m)
  await m.waitForFunction(()=>getComputedStyle(document.querySelector('.atmosphere')).opacity==='0')
  await m.keyboard.press('Escape')
  await m.emulateMedia({reducedMotion:'reduce'})
  await setTrack(m,{})
  await btn(m,'Текст песни').click()
  await setTrack(m,null)
  await checkIdle(m)
  await m.evaluate(()=>{window.accessDenied=true;window.dispatchEvent(new Event('focus'))})
  await m.getByText('Нет доступа к музыке').waitFor()
  await checkIdle(m)
  await m.evaluate(()=>{window.accessDenied=false})
  await setTrack(m,{playing:true})
  await btn(m,'Пауза').waitFor()
  assert.equal(await m.locator('.solo .player-body').evaluate(el=>el.getAnimations().length),0)
  assert.equal(await m.locator('.text-prompt').count(),0)
  await btn(m,'Текст песни').click()
  await btn(m,'Включить поиск').waitFor()
  await m.close()
  console.log('PASS manual choice, dialog sizes, highlighting, cache, idle polling, motion, access errors, track change')
  const w = await surface('music',364,148)
  await btn(w,'Воспроизвести').waitFor()
  // Measure the centre and the rim separately. The transparent panel must
  // still own the pointer without fading the cover or the glass edge.
  for (const transparency of [0,50,100]) {
    await w.evaluate(transparency=>window.patch({id:'music',changes:{transparency,blur:0,glass:100}}),transparency)
    await w.waitForFunction(t=>Number(getComputedStyle(document.querySelector('.mini-backdrop')).getPropertyValue('--shade'))===1-t/100,transparency)
    const bytes=await w.screenshot({omitBackground:true})
    const sample=await w.evaluate(async data=>{
      const bitmap=await createImageBitmap(new Blob([new Uint8Array(data)],{type:'image/png'}))
      const ctx=new OffscreenCanvas(bitmap.width,bitmap.height).getContext('2d')
      ctx.drawImage(bitmap,0,0)
      return {alpha:ctx.getImageData(300,64,1,1).data[3], cover:ctx.getImageData(65,70,1,1).data[3],
        edge:ctx.getImageData(60,0,1,1).data[3],
        target:document.elementFromPoint(300,64).classList.contains('music-open')}
    },Array.from(bytes))
    assert(Math.abs(sample.alpha-(1-transparency/100)*255)<=1,JSON.stringify(sample))
    assert.equal(sample.cover,255)
    assert(sample.edge>120,JSON.stringify(sample))
    assert.equal(sample.target,true)
  }
  assert.equal(await w.locator('.wall-sample,.lens').count(),0)
  assert.equal(await w.locator('.mini-glass[data-glass-host]').count(),1)
  await w.evaluate(()=>window.patch({id:'music',changes:{glass:0}}))
  await w.waitForFunction(()=>getComputedStyle(document.querySelector('.mini-rim')).opacity==='0')
  await w.evaluate(()=>window.patch({id:'music',changes:{panel:false,glass:100}}))
  await w.locator('.mini-rim,.mini-backdrop').first().waitFor({state:'detached'})
  await w.evaluate(()=>window.patch({id:'music',changes:{panel:true}}))
  await w.locator('.mini-rim').waitFor()
  console.log('PASS desktop music alpha 0/50/100%, glass rim, refraction, panel toggle, artwork and pointer target')
  const bar = w.locator('.mini-progress')
  const slider = bar.getByRole('slider',{name:'Позиция трека'})
  const {x,y,width,height} = await bar.boundingBox()
  const lineY = y + height/2
  await w.mouse.move(x+width*.51,lineY)
  assert.equal(await bar.locator('output').textContent(),'0:48')
  assert.equal(await family(w,'.mini-info strong'),rubik)
  await changeFont(w,'Georgia')
  assert.equal(await family(w,'.mini-info > span'),georgia)
  assert.equal(await family(w,'.mini-progress output'),georgia)
  await w.mouse.click(x+width*.25,lineY)
  const seeks = async () => (await calls(w,'media_action')).filter(a=>a.action==='seek')
  assert.equal((await seeks()).length,1)
  assert(Math.abs((await seeks())[0].at-24)<1)
  await w.mouse.move(x+width*.25,lineY)
  await w.mouse.down()
  await w.mouse.move(x+width*.75,lineY+22,{steps:10})
  assert(Math.abs(Number(await slider.inputValue())-72)<1)
  assert.equal((await seeks()).length,1)
  await w.mouse.up()
  assert.equal((await seeks()).length,2)
  assert(Math.abs((await seeks())[1].at-72)<1)
  await slider.press('ArrowLeft')
  assert(Math.abs((await seeks())[2].at-67)<1)
  assert.equal((await calls(w,'open_player')).length,0)
  assert.equal((await calls(w,'drag')).length,0)
  await w.evaluate(()=>{window.track.can.seek=false;window.dispatchEvent(new Event('focus'))})
  await w.waitForFunction(()=>document.querySelector('.mini-progress input').disabled)
  await w.mouse.click(x+width*.7,lineY)
  assert.equal((await seeks()).length,3)
  assert.equal((await calls(w,'open_player')).length,0)
  await w.evaluate(()=>{window.track.can.seek=true;window.dispatchEvent(new Event('focus'))})
  await w.waitForFunction(()=>!document.querySelector('.mini-progress input').disabled)
  await w.mouse.click(72,73)
  assert.equal((await calls(w,'open_player')).length,1)
  await btn(w,'Воспроизвести').click()
  assert.equal((await calls(w,'media_action')).at(-1).action,'toggle')
  await w.mouse.move(60,40)
  await w.evaluate(()=>{
    window.addEventListener('pointerdown', e => {
      window.captured = e.defaultPrevented && document.querySelector('.floating').hasPointerCapture(e.pointerId)
    }, {once:true})
  })
  await w.mouse.down()
  assert.equal(await w.evaluate(()=>window.captured),true)
  assert.equal(await w.locator('.music-open').evaluate(el =>
    el.dispatchEvent(new DragEvent('dragstart',{bubbles:true,cancelable:true}))),false)
  await w.mouse.move(102,80,{steps:4})
  await w.mouse.up()
  assert.equal((await calls(w,'open_player')).length,1)
  assert((await calls(w,'drag')).length > 0)
  const stopped = (await calls(w,'drag')).length
  await w.mouse.move(45,76)
  await btn(w,'Открыть плеер').press('Enter')
  await w.touchscreen.tap(72,73)
  assert.equal((await calls(w,'open_player')).length,3)
  assert.equal((await calls(w,'drag')).length,stopped)
  for(const [width,height] of [[164,94],[300,300],[900,100],[364,158],[364,148]]) {
    await w.setViewportSize({width,height})
    const r=await w.locator('.transport').boundingBox()
    assert(r.x>=0 && r.y>=0 && r.x+r.width<=width+1 && r.y+r.height<=height+1)
    const b=await bar.boundingBox()
    const hit=await slider.boundingBox()
    assert(hit.y+hit.height<=r.y+1)
    const count=(await seeks()).length
    await w.mouse.click(b.x+b.width*.5,b.y+b.height/2)
    assert.equal((await seeks()).length,count+1)
    assert(Math.abs((await seeks()).at(-1).at-48)<1)
  }
  await setTrack(w,null)
  await w.locator('.resting .mini-invite').waitFor()
  assert.equal(await w.locator('.mini-progress,.transport,.mini-cover').count(),0)
  if(process.env.VITRA_PREVIEWS)await w.screenshot({path:'.tools/idle-mini.png'})
  await setTrack(w,{})
  await btn(w,'Воспроизвести').waitFor()
  await w.close()
  console.log('PASS desktop open, drag, compact controls, seek, time hint, disabled sources, sizes')
  await artworkScenarios()
  const f = await surface('player',1280,720)
  const expand = btn(f,'Фулл текст')
  await btn(f,'Включить поиск').waitFor()
  assert(await expand.isDisabled())
  await btn(f,'Включить поиск').click()
  await f.locator('.song-line.current').waitFor()
  await f.evaluate(()=>document.fonts.ready)
  const lyricsRequestsBeforeExpand = requests.length
  await expand.click()
  await f.locator('.full-lyrics').waitFor()
  assert.equal(await expand.getAttribute('aria-pressed'),'true')
  assert.equal(await f.locator('.sleeve').evaluate(el=>el.getAnimations().length),0)
  assert.equal(await f.locator('.music-stage').evaluate(el=>getComputedStyle(el,'::before').opacity),'1')
  for (const [width,height] of [[1920,1080],[800,520],[768,1024],[390,844],[320,568],[1280,720]]) {
    await f.setViewportSize({width,height})
    await f.waitForFunction(()=> {
      const el = document.querySelector('.verse')
      return el.dataset.size === el.clientWidth+'/'+el.clientHeight
    })
    const [cover,line,verse,panel,keys,slider] = await f.evaluate(() =>
      ['.sleeve','.current .line-content','.verse','.playback-glass','.transport','.position']
        .map(s=>document.querySelector(s).getBoundingClientRect().toJSON()))
    assert(cover.right < 0 && Math.abs(line.x + line.width/2 - width/2)<2)
    assert(Math.abs(line.y + line.height/2 - verse.y - verse.height/2)<2)
    assert(verse.bottom <= panel.top && panel.bottom <= height && panel.top > height*.6)
    assert(Math.abs(panel.x+panel.width/2 - width/2)<2 && panel.x>=0)
    assert(keys.right <= slider.left || slider.bottom <= keys.top)
    assert.equal(await f.locator('.song-line.current').textContent(),'Третья строка')
  }
  assert.equal(requests.length,lyricsRequestsBeforeExpand)
  assert.equal((await calls(f,'media_action')).length,0)
  await f.getByText('Четвёртая строка',{exact:true}).click()
  assert.equal((await calls(f,'media_action')).at(-1).at,32)
  await btn(f,'Настройки плеера').click()
  await f.keyboard.press('f')
  await f.keyboard.press('Escape')
  assert.equal(await expand.getAttribute('aria-pressed'),'true')
  await f.keyboard.press('Escape')
  assert.equal(await expand.getAttribute('aria-pressed'),'false')
  assert.equal((await calls(f,'plugin:window|close')).length,0)
  await f.evaluate(()=>document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'а',code:'KeyF',bubbles:true})))
  await f.locator('.full-lyrics').waitFor()
  await expand.click()
  assert.equal(await expand.getAttribute('aria-pressed'),'false')
  await f.emulateMedia({reducedMotion:'no-preference'})
  await f.keyboard.press('f')
  await f.waitForFunction(()=>document.querySelector('.sleeve').getAnimations().some(a=>a.transitionProperty===undefined))
  await f.waitForTimeout(140)
  await f.keyboard.press('f')
  await f.waitForFunction(()=>!document.querySelector('.sleeve').getAnimations().length)
  assert((await f.locator('.sleeve').boundingBox()).x>0)
  assert.equal(await f.locator('.song-line.current').textContent(),'Четвёртая строка')
  await f.emulateMedia({reducedMotion:'reduce'})
  const plain = Array.from({length:80},(_,i)=>'Текст без меток '+i).join('\n')
  await f.locator('input[type=file]').setInputFiles({name:'plain.txt',mimeType:'text/plain',buffer:Buffer.from(plain)})
  await f.locator('.verse.plain').waitFor()
  const middleRow = () => f.locator('.verse').evaluate(el => Array.from(el.children)
    .find(row=>row.offsetTop+row.offsetHeight>=el.scrollTop+el.clientHeight/2).textContent)
  await f.locator('.verse').evaluate(el=>el.scrollTop=el.scrollHeight*.4)
  const reading = await middleRow()
  await f.keyboard.press('f')
  await f.locator('.full-lyrics .verse.plain').waitFor()
  assert.equal(await middleRow(),reading)
  await btn(f,'Текст песни').click()
  assert.equal(await middleRow(),reading)
  await expand.click()
  await f.locator('.full-lyrics').waitFor()
  await setTrack(f,null)
  await checkIdle(f)
  await setTrack(f,{})
  await f.locator('.split .verse.plain').waitFor()
  assert.equal(await expand.getAttribute('aria-pressed'),'false')
  await f.close()
  console.log('PASS full lyrics, layout, motion reversal, seek, Esc and reading position')
  const web = await surface('player',1366,768,false)
  await btn(web,'Пропустить').click()
  for(const [width,height] of [[1920,1080],[1366,768],[1280,720],[1024,600],[800,520],[390,844],[320,568]]) {
    await web.setViewportSize({width,height})
    await web.locator('.song-line.current').waitFor()
    await web.waitForFunction(()=>{
      const verse=document.querySelector('.verse')
      return verse.dataset.size === verse.clientWidth+'/'+verse.clientHeight
    })
    const r=await web.locator('.transport').boundingBox()
    assert(r.x>=0 && r.y>=0 && r.x+r.width<=width+1 && r.y+r.height<=height+1)
    const glass=await web.locator('.playback-glass').boundingBox()
    assert(glass.x>=0 && glass.y>=0 && glass.x+glass.width<=width+1 && glass.y+glass.height<=height+1)
    assert(glass.x<r.x && glass.y<r.y && glass.x+glass.width>r.x+r.width && glass.y+glass.height>r.y+r.height)
    const keys=await web.locator('.transport button').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().toJSON()))
    assert.equal(keys.length,5)
    const lens=await web.locator('.transport').evaluate(el=>{
      const style=getComputedStyle(el)
      return [parseFloat(style.borderRadius),style.backgroundColor,getComputedStyle(el,'::before').pointerEvents]
    })
    assert(lens[0]>=r.height/2 && lens[1]!=='rgba(0, 0, 0, 0)' && lens[2]==='none')
    keys.forEach((key,i)=>{
      assert(Math.abs(key.width-key.height)<1 && key.height>=28)
      assert(key.x>=r.x+5 && key.right<=r.x+r.width-5)
      assert(key.y>=r.y+5 && key.bottom<=r.y+r.height-5)
      if(i)assert(key.x-keys[i-1].right>=4)
    })
    const fills=await web.locator('.transport button').evaluateAll(nodes=>nodes.map(el=>getComputedStyle(el).backgroundColor))
    assert.equal(fills[2],'rgb(255, 255, 255)')
    assert(fills.every((color,i)=>i===2 || color==='rgba(0, 0, 0, 0)'))
    const active=await web.locator('.song-line.current').boundingBox()
    assert(active.y > 0 && active.y+active.height < height)
    if(width<=height) {
      const verse = await web.locator('.verse').boundingBox()
      assert(verse.y+verse.height<=glass.y)
    }
  }
  await web.setViewportSize({width:1280,height:720})
  await web.emulateMedia({reducedMotion:'no-preference'})
  await btn(web,'Настройки плеера').click()
  await btn(web,'Компактный').click()
  await btn(web,'Островок').click()
  await web.getByRole('slider',{name:'Матовость'}).press('ArrowLeft')
  await web.waitForFunction(()=>JSON.parse(localStorage.getItem('vitra')).music.playerIsland.matte===77)
  await web.reload()
  await web.locator('.playback').waitFor()
  await web.locator('.vol-compact').waitFor()
  assert.equal(await web.locator('.playback').evaluate(el=>el.style.getPropertyValue('--island-matte')),'0.77')
  await web.close()
  console.log('PASS full-screen layout, reduced motion, no WebGL')
  assert.deepEqual(errors,[])
} finally { await browser.close() }
