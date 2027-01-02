// Run against the built UI. No display settings on the host are changed.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import path from 'node:path'

const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-webgl'] })
const displays = [
  { id: 'main', number: 1, scale: 1, x: 0, y: 0, width: 1920, height: 1080, left: 0, top: 0, right: 1920, bottom: 1000 },
  { id: 'left', number: 2, scale: 1.5, x: -2560, y: -360, width: 2560, height: 1440, left: 60, top: 0, right: 2560, bottom: 1440 },
  { id: 'top', number: 3, scale: 1.25, x: 0, y: -1200, width: 1920, height: 1200, left: 0, top: 50, right: 1920, bottom: 1200 },
]
try {
  const page = await browser.newPage({ viewport: { width: 1320, height: 860 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(5000)
  await page.route('http://tauri.localhost/**', (route) => {
    const file = new URL(route.request().url()).pathname.slice(1) || 'index.html'
    return route.fulfill({ path: path.resolve('dist', file) })
  })
  await page.addInitScript((screens) => {
    window.isTauri = true
    const callbacks = [], events = {}
    window.changeWallpaper = () => callbacks[events['wallpaper-changed']]({ payload: null })
    window.screensChanged = (payload) => callbacks[events['displays-changed']]({ payload })
    window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} }
    window.__TAURI_INTERNALS__ = {
      metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main' } },
      transformCallback: (fn) => callbacks.push(fn) - 1,
      async invoke(method, args) {
        if (method === 'plugin:event|listen') return events[args.event] = args.handler
        if (method === 'wallpaper') {
          if (window.noWallpaper) throw Error('Нет локальных обоев')
          const canvas = new OffscreenCanvas(2, 2)
          canvas.getContext('2d').fillRect(0, 0, 2, 2)
          return (await canvas.convertToBlob()).arrayBuffer()
        }
        if (method === 'load') {
          window.cfg = JSON.parse(localStorage.getItem('cfg')) ?? args.defaults
          window.cfg.music.enabled = false
          window.cfg.wall = 1 // Saved before the preview used Windows wallpaper automatically.
          return structuredClone({ ...window.cfg, displays: screens })
        }
        if (method === 'change') {
          Object.assign(args.id === 'general' ? window.cfg : window.cfg[args.id], args.changes)
          localStorage.setItem('cfg', JSON.stringify(window.cfg))
        }
        if (method === 'drag') {
          window.grab = args.grab
          await new Promise((resolve) => setTimeout(resolve, 60))
          return { monitor: 'left', x: 760, y: 511, w: 420, h: 210, centerX: false }
        }
      },
    }
  }, displays)
  const open = () => page.getByRole('button', { name: 'Рабочий стол' }).click()
  const pin = page.locator('.pin')
  const picker = page.getByLabel('Экран', { exact: true })
  const screen = (i) => page.locator('.monitor').nth(i)
  const center = async (item) => {
    const b = await item.boundingBox()
    return [b.x + b.width / 2, b.y + b.height / 2]
  }
  const clock = () => page.evaluate(() => window.cfg.clock)
  await page.goto('http://tauri.localhost/')
  const background = () => page.locator('.scenery').first().evaluate((el) => el.style.backgroundImage)
  await page.waitForSelector('.preview .scenery[style*="blob:"]')
  const first = await background()
  await page.evaluate(() => window.changeWallpaper())
  await page.waitForFunction((old) => document.querySelector('.scenery').style.backgroundImage !== old, first)
  const second = await background()
  assert.match(second, /blob:/)
  await open()
  assert.equal(await background(), second)
  await page.evaluate(() => {
    window.noWallpaper = true
    window.changeWallpaper()
  })
  await page.waitForFunction(() => !document.querySelector('.scenery').style.backgroundImage)
  assert.equal(await page.locator('.monitor').evaluateAll((items) =>
    items.some((el) => getComputedStyle(el).backgroundImage.includes('url('))), false)
  await page.evaluate(() => {
    window.noWallpaper = false
    window.changeWallpaper()
  })
  await page.waitForSelector('.monitor[style*="blob:"]')
  assert.equal(await picker.inputValue(), 'main')
  await page.mouse.move(...await center(pin))
  await page.mouse.down()
  await page.mouse.move(...await center(screen(1)), { steps: 14 })
  await page.mouse.up()
  await page.waitForFunction(() => window.cfg.clock.monitor === 'left' && window.cfg.clock.y === 375)
  assert.equal((await clock()).x, 643)
  assert.equal(await picker.inputValue(), 'left')
  await page.reload()
  await open()
  assert.equal(await picker.inputValue(), 'left')
  await picker.selectOption('top')
  await page.getByRole('button', { name: 'В центр экрана' }).click()
  await page.waitForFunction(() => window.cfg.clock.monitor === 'top' && window.cfg.clock.x === 558)
  assert.equal((await clock()).y, 375)
  await page.getByText('Закрепить по центру', { exact: true }).click()
  await picker.selectOption('left')
  await page.waitForFunction(() => window.cfg.clock.centerX && window.cfg.clock.monitor === 'left')
  assert.equal((await clock()).x, 643)
  await page.getByRole('button', { name: 'Заблокировать' }).click()
  assert(await picker.isDisabled())
  const saved = await clock()
  await page.evaluate((s) => window.screensChanged(s), displays.slice(0, 1))
  await page.waitForSelector('.monitor-number', { state: 'detached' })
  assert.equal(await picker.inputValue(), '')
  await page.getByText('Размер и позиция', { exact: true }).click()
  assert.equal(await page.getByLabel('Слева', { exact: true }).inputValue(), '750')
  await page.evaluate((s) => window.screensChanged(s), displays)
  await screen(2).waitFor()
  assert.deepEqual(await clock(), saved)
  assert.equal(await picker.inputValue(), 'left')
  await page.getByRole('button', { name: 'Разблокировать' }).click()
  await page.getByRole('button', { name: 'Вернуть на исходное место' }).click()
  await page.waitForFunction(() => window.cfg.clock.monitor === 'main' && !window.cfg.clock.centerX)
  if (process.env.VITRA_PREVIEWS) await page.screenshot({path:'.tools/0213-monitors.png'})
  await page.goto('http://tauri.localhost/?test=drag#clock')
  await page.locator('.floating').waitFor()
  await page.mouse.move(660, 430)
  await page.mouse.down()
  await page.mouse.move(685, 441, { steps: 3 })
  await page.mouse.up()
  await page.waitForFunction(() => window.cfg.clock.monitor === 'left')
  assert.deepEqual(await page.evaluate(() => window.grab), [0.5, 0.5])
  assert.equal((await clock()).x, 760)
  assert.deepEqual(errors, [])
  console.log('PASS wallpaper refresh and fallback, mixed DPI, map and desktop drag, selection, restart, centering, lock, hotplug, reset')
} finally {
  await browser.close()
}
