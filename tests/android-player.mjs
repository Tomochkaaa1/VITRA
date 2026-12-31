// Run after building player-android. Use its actual packaged HTML, CSS and JS
// with an asynchronous test double in place of the Android MediaController.
import assert from 'node:assert/strict'
import path from 'node:path'
import fs from 'node:fs/promises'
import {chromium} from 'playwright-core'
const webgl = !!process.env.VITRA_TEST_WEBGL
const browser = await chromium.launch({channel:'chrome',args:webgl ? ['--enable-unsafe-swiftshader'] : ['--disable-webgl']})
const origin = 'https://appassets.androidplatform.net'
const errors = [], external = []
const page = await browser.newPage({viewport:{width:360,height:740},hasTouch:true,isMobile:true,reducedMotion:'reduce'})
page.setDefaultTimeout(webgl ? 30000 : 7500)
page.on('pageerror',e=>errors.push(String(e)))
page.on('console',e=>{ if(e.type()==='error')errors.push(e.text()) })
const button = name=>page.getByRole('button',{name,exact:true})
const tap = name=>button(name).tap()
const back = ()=>page.evaluate(()=>window.dispatchEvent(new Event('vitra-back')))
const menu = ()=>tap('Настройки плеера')
const checkLyricsOnly = async () => {
  const stage = page.locator('.full-lyrics')
  await stage.locator('.verse').waitFor()
  await page.waitForFunction(()=>!document.querySelector('.song-text').getAnimations().length)
  assert.deepEqual(await stage.locator('button:visible:not(.song-line)').evaluateAll(
    buttons=>buttons.map(button=>button.getAttribute('aria-label'))),['Настройки плеера'])
  assert.equal(await stage.locator('.record:visible,.source-name:visible,.song-text small:visible,input:visible').count(),0)
  const verse = await stage.locator('.verse').boundingBox()
  assert.equal(verse.y,0)
  assert.equal(verse.height,page.viewportSize().height)
}
const motion = page.getByRole('switch',{name:'Меньше анимаций'})
const backgroundMotion = () => page.locator('.atmosphere img').evaluate(el=>getComputedStyle(el).animationName)
const changes = key=>page.evaluate(key=>window.commands.filter(c=>c[0]===key).map(c=>c[1]),key)
const shot = async name=>{
  if (process.env.VITRA_PREVIEWS) await page.screenshot({path:'output/VITRA-Android-'+name+'.png'})
}
try {
  const png = (await fs.readFile('public/sundown.png')).toString('base64')
  await page.route('**/*',async route=>{
    const url = new URL(route.request().url())
    if (url.origin===origin) return route.fulfill({path:path.resolve('player-android/build/assets',url.pathname.slice(1))})
    external.push(url.hostname)
    const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Lrclib-Client'}
    if (url.hostname==='translate.googleapis.com') {
      const dict={'The city falls asleep':'Город засыпает','The tide is coming in':'Прилив приближается','A distant train':'Далёкий поезд'}
      const lines = new URLSearchParams(route.request().postData()).getAll('q')
      return route.fulfill({headers,json:lines.map(row=>[dict[row],'en'])})
    }
    if (url.hostname==='lrclib.net') return route.fulfill({headers,json:[{trackName:'На краю лета',artistName:'VITRA',duration:96,
      syncedLyrics:'[00:02]На причале горит фонарь\n[00:12]Вечер на берегу\n[00:19]The tide is coming in\n[00:25]<00:25>The <00:25.5>city <00:25.9>falls <00:27>asleep\n[00:32]И только волны шумят\n[00:45]A distant train'}]})
    return route.abort()
  })
  await page.addInitScript(({png,webgl})=>{
    Object.defineProperty(navigator,'hardwareConcurrency',{value:webgl ? 8 : 4})
    window.enabled=false
    window.commands=[]
    window.track={title:'На краю лета',artist:'VITRA',album:'Вода',source:'ru.yandex.music:1|Яндекс Музыка',
      duration:96,position:26,playing:false,rate:1,shuffle:false,repeat:0,
      can:{toggle:true,seek:true,next:true,previous:true,repeat:false,shuffle:true}}
    let volume={level:55,muted:false}
    window.VitraAndroid={post(id,command,payload){
      const args=JSON.parse(payload)
      window.commands.push([command,args])
      setTimeout(()=>{
        let value=null
        if(command==='media_state'){
          if(!window.enabled)return window.vitraReply(id,false,'Нет доступа')
          value=window.track && {...window.track, queue:args.queue ? window.queue ?? null : undefined}
        }else if(command==='media_art')value=png
        else if(command==='media_volume')value=volume=args.target||volume
        else if(command==='media_action'){
          if(args.action==='toggle')window.track.playing=!window.track.playing
          if(args.action==='seek')window.track.position=args.at
        }
        window.vitraReply(id,true,structuredClone(value))
      },10)
    }}
  },{png,webgl})
  await page.goto(origin+'/index.html')
  await button('Настроить плеер').waitFor()
  await page.evaluate(()=>document.fonts.ready)
  await shot('welcome')
  await tap('Настроить плеер')
  await tap('Яндекс Музыка')
  await button('Открыть настройки').waitFor()
  await shot('access')
  await tap('Открыть настройки')
  assert.equal((await changes('notification_settings')).length,1)
  await page.evaluate(()=>{window.enabled=true;window.dispatchEvent(new Event('focus'))})
  await tap('Открыть Яндекс Музыка')
  assert.equal((await changes('open_streaming_service'))[0].service,'yandex')
  await tap('Продолжить без музыки')
  await page.locator('.sync-save').tap()
  await tap('Продолжить')
  await tap('Начать слушать')
  await page.locator('.no-session').waitFor()
  await page.evaluate(()=>{window.track.playing=true;window.dispatchEvent(new Event('focus'))})
  await tap('Пауза')
  await button('Воспроизвести').waitFor()
  assert.deepEqual(external,[])
  assert(await button('Повтор').isDisabled())
  assert.equal(await page.locator('.source-name').textContent(),'Яндекс Музыка')
  await page.waitForFunction(()=>document.querySelector('.sleeve img').src.startsWith('blob:'))
  assert(!(await changes('media_state')).some(args=>args.queue))
  await page.evaluate(()=>{
    const song=title=>({title,artist:'VITRA'})
    window.queue={previous:['Полдень','Вечер'].map(song),next:['Маяк','Фонари','Море','Рассвет'].map(song)}
  })
  await tap('Плейлист')
  const playlist=page.getByRole('region',{name:'Плейлист'})
  await playlist.getByText('Маяк').waitFor()
  assert.deepEqual(await playlist.locator('li strong').allTextContents(),['Маяк','Фонари','Море','Вечер','Полдень'])
  await tap('Все (4)')
  await playlist.getByText('Рассвет').waitFor()
  await shot('playlist')
  await page.evaluate(()=>{window.queue.next=[];window.dispatchEvent(new Event('focus'))})
  await playlist.getByText('Очередь закончилась').waitFor()
  await page.evaluate(()=>{window.queue=null;window.dispatchEvent(new Event('focus'))})
  await playlist.getByText('Приложение не передало очередь.').waitFor()
  await back()
  await playlist.waitFor({state:'detached'})
  assert.equal((await changes('close')).length,0)
  await tap('Включить поиск')
  await page.locator('.current .singing').waitFor()
  await page.emulateMedia({reducedMotion:'no-preference'})
  assert.match(await backgroundMotion(),/currents/)
  if(webgl) await page.locator('.playback-glass[data-glass-ready]').waitFor({state:'attached'})
  await tap('Фулл текст')
  await checkLyricsOnly()
  await back()
  await page.locator('.record').waitFor()
  if(webgl) await page.locator('.playback-glass[data-glass-ready]').waitFor({state:'attached'})
  await menu()
  assert.equal(await motion.isChecked(),false)
  await motion.tap()
  await page.locator('html[data-reduced-motion]').waitFor()
  assert(await motion.isChecked())
  assert.equal(await backgroundMotion(),'none')
  assert.equal(await page.locator('.playback-glass[data-glass-ready]').count(),0)
  await shot('reduced')
  await back()
  await tap('Фулл текст')
  await checkLyricsOnly()
  assert.equal((await changes('full_lyrics')).at(-1).enabled,true)
  assert.equal(await page.locator('.music-stage').evaluate(el=>el.getAnimations({subtree:true}).length),0)
  assert.equal(await page.locator('.current .singing').textContent(),'falls ')
  await page.locator('.verse').dispatchEvent('touchmove')
  await page.locator('.verse.browsing').waitFor()
  await checkLyricsOnly()
  await page.locator('.current').tap()
  await page.locator('.verse.tracking').waitFor()
  assert.equal((await changes('media_action')).at(-1).at,25)
  await menu()
  await button('Вернуться к плееру').waitFor()
  await back()
  await checkLyricsOnly()
  await menu()
  await tap('Вернуться к плееру')
  await button('Фулл текст').waitFor()
  assert.deepEqual((await changes('full_lyrics')).slice(-2),[{enabled:true},{enabled:false}])
  assert(await button('Воспроизвести').isVisible())
  await menu()
  await tap('Русский')
  await page.locator('.current .line-translation').waitFor()
  await page.locator('.translation-settings').evaluate(e=>e.scrollIntoView({block:'center'}))
  await shot('settings')
  await back()
  await page.locator('.text-menu').waitFor({state:'hidden'})
  assert.equal(await page.locator('.current .line-translation').textContent(),'(Город засыпает)')
  for (const [width,height] of [[320,568],[360,740],[412,860],[800,360],[768,1024]]) {
    await page.setViewportSize({width,height})
    for (const mode of ['split','full','solo']) {
      if (mode==='full') await tap('Фулл текст')
      if (mode==='solo') { await back(); await tap('Текст песни') }
      await page.waitForTimeout(110)
      await shot(mode+'-'+width)
      if(mode==='full') {
        await checkLyricsOnly()
        const line=await page.locator('.song-line.current').boundingBox()
        assert(Math.abs(line.y+line.height/2-height/2)<2)
        const settings=await button('Настройки плеера').boundingBox()
        assert(settings.x>=0 && settings.x+settings.width<=width && settings.y>=0 && settings.y+settings.height<line.y)
        continue
      }
      for (const selector of ['.playback-glass','.key-toggle','.record-label','.lyrics-tools']) {
        const box=await page.locator(selector).boundingBox()
        assert(box && box.x>=-1 && box.x+box.width<=width+1 && box.y>=0 && box.y+box.height<=height+1,
          JSON.stringify({mode,width,height,selector,box}))
      }
      if(mode==='solo') await tap('Текст песни')
    }
  }
  await page.setViewportSize({width:360,height:740})
  await page.locator('.current .line-translation').tap()
  assert.equal((await changes('media_action')).at(-1).at,25)
  await tap('Выключить звук')
  await page.waitForFunction(()=>window.commands.some(([key,args])=>key==='media_volume' && args.target?.muted))
  await menu()
  await tap('Виджет и шрифт')
  await page.locator('.android-font select').selectOption('Manrope Variable')
  await tap('Добавить на главный экран')
  await page.waitForFunction(()=>window.commands.some(([key,args])=>key==='widget_style' && args.font==='Manrope Variable'))
  assert.equal((await changes('pin_widget')).length,1)
  await back()
  await page.getByRole('button',{name:/Приоритет поиска/}).tap()
  await page.locator('dialog.sync-setup').waitFor()
  await back()
  await page.locator('dialog').waitFor({state:'detached'})
  await page.getByLabel('Файл с текстом').setInputFiles({name:'plain.txt',mimeType:'text/plain',buffer:Buffer.from('Без меток времени')})
  await page.locator('.verse.plain').waitFor()
  await tap('Фулл текст')
  await checkLyricsOnly()
  await page.evaluate(()=>{ window.savedTrack=window.track; window.track=null; window.dispatchEvent(new Event('focus')) })
  await page.locator('.no-session').waitFor()
  assert.equal((await changes('full_lyrics')).at(-1).enabled,false)
  await page.evaluate(()=>{ window.track=window.savedTrack; window.dispatchEvent(new Event('focus')) })
  await page.locator('.record').waitFor()
  await page.getByLabel('Файл с текстом').setInputFiles({name:'one.lrc',mimeType:'text/plain',buffer:Buffer.from('[00:01]Свой текст')})
  await page.getByText('Свой текст').waitFor()
  await page.reload()
  await button('Открыть настройки').waitFor()
  await page.evaluate(()=>{window.enabled=true;window.dispatchEvent(new Event('focus'))})
  await page.getByText('Свой текст').waitFor()
  await menu()
  assert(await motion.isChecked())
  assert.equal(await backgroundMotion(),'none')
  await motion.tap()
  await page.locator('html[data-reduced-motion]').waitFor({state:'detached'})
  assert.match(await backgroundMotion(),/currents/)
  if(webgl) await page.locator('.playback-glass[data-glass-ready]').waitFor({state:'attached'})
  await page.emulateMedia({reducedMotion:'reduce'})
  assert.equal(await backgroundMotion(),'none')
  assert.equal(await button('Русский').getAttribute('aria-pressed'),'true')
  await tap('Duet Mode')
  assert.equal(await button('Автоматически').getAttribute('aria-pressed'),'true')
  assert(await page.locator('.panel-settings').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await page.getByRole('switch',{name:'Имена при смене партии'}).tap()
  await back()
  await back()
  await page.getByLabel('Файл с текстом').setInputFiles({name:'duet.lrc',mimeType:'text/plain',
    buffer:Buffer.from('[Куплет: Первая]\n[00:03]Перед рассветом\n[Куплет: Вторая]\n[00:23]На берегу\n[Припев: Вместе]\n[00:35]Новый день')})
  await page.locator('.current [data-voice=right] .vocal-name').waitFor()
  assert.equal(await page.locator('.current .vocal-name').textContent(),'Вторая')
  await shot('duet')
  await menu()
  await tap('Duet Mode')
  await tap('Исправить партии')
  assert(await page.locator('.duet-editor').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await tap('Исполнитель неизвестен')
  await page.locator('.current [data-attribution=unknown]').waitFor()
  await tap('Снять правку')
  await page.locator('.current [data-voice=right]').waitFor()
  await back()
  await back()
  await tap('Пример без звука')
  await page.locator('.song-line.current').waitFor()
  await tap('Плейлист')
  await tap('Следующий трек')
  assert.equal(await page.locator('.record-label strong').textContent(),'Вечерний поезд')
  assert.deepEqual(await playlist.locator('li strong').allTextContents(),
    ['Свет в окнах','Домой','На краю лета','У причала','Первый фонарь'])
  for (const [width,height] of [[320,568],[800,360],[360,740]]) {
    await page.setViewportSize({width,height})
    const panel=await playlist.boundingBox()
    const controls=await page.locator('.playback-glass').boundingBox()
    assert(panel.x>=0 && panel.x+panel.width<=width && panel.y>=0 && panel.y+panel.height<=height)
    assert(panel.y+panel.height<=controls.y || controls.x+controls.width<=panel.x)
    assert(await playlist.locator('.playlist-scroll').evaluate(el=>el.clientWidth>=el.scrollWidth))
  }
  await shot('playlist-demo')
  await tap('Предыдущий трек')
  assert.equal(await page.locator('.record-label strong').textContent(),'На краю лета')
  await tap('Закрыть плейлист')
  await page.locator('.song-line.current').waitFor()
  await page.emulateMedia({reducedMotion:'no-preference'})
  await menu()
  await motion.tap()
  await back()
  const timeline = page.getByRole('slider',{name:'Позиция трека'})
  const start = Number(await timeline.inputValue())
  await page.waitForFunction(t=>Number(document.querySelector('.position input').value)>t,start)
  assert.equal(await page.locator('.equalizer i').first().evaluate(el=>getComputedStyle(el).animationName),'none')
  await tap('Пауза')
  await button('Воспроизвести').waitFor()
  const paused = await timeline.inputValue()
  await page.waitForTimeout(330)
  assert.equal(await timeline.inputValue(),paused)
  await back()
  await page.waitForFunction(()=>window.commands.some(([key])=>key==='close'))
  assert.deepEqual(errors,[])
  console.log('PASS Android bridge, permissions, service, media, missing actions, lyrics, translation, touch, volume, widget, back, files and persistence')
} finally {
  if(errors.length)console.log(errors)
  await shot('last')
  await browser.close()
}
