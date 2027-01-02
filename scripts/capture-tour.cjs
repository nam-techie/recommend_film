// Retakes the pictures of /gioi-thieu, and where to draw on them, from the real screens.
// Guest screens come from the running site, member screens from the same components with made-up people (tour-fixture/).
// Run: node scripts/dev-karaoke-local.cjs, then node scripts/capture-tour.cjs <movie-slug> [only these shots...]
const fs = require('node:fs/promises')
const path = require('node:path')
const sharp = require('sharp')
const root = path.resolve(__dirname, '..'), fixture = path.join(__dirname, 'tour-fixture')
const base = process.env.CINEMIND_URL || 'http://localhost:3000', members = 'http://127.0.0.1:4319'
const [slug, ...only] = process.argv.slice(2)
if (!slug) { console.error('Missing movie slug'); process.exit(1) }

const room = { id: 'PHIM26', roomName: 'Tối thứ bảy', accessMode: 'link', requiresPassword: false, syncCapability: 'full', playback: { currentTime: 0, isPlaying: false }, hostName: 'Minh Anh', userCount: 3, maxMembers: 8, createdAt: 0, expiresAt: 4e12, status: 'active' }
const button = (page, name) => page.getByRole('button', { name }).locator('visible=true').first()
const member = view => page => page.goto(`${members}/?v=${view}`)
const site = url => page => page.goto(base + url, { waitUntil: 'domcontentloaded', timeout: 120000 })
const tier = (url, theme) => async page => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.addInitScript(value => localStorage.setItem('cinemind:appearance', JSON.stringify({ theme: value, lanyard: true })), theme)
  await page.goto(`${base}${url}?previewPlan=ultra`, { waitUntil: 'domcontentloaded', timeout: 120000 })
}

/** name: [open the screen and return what to point at, options] */
const shots = {
  pick: async page => { await site(`/movie/${slug}`)(page); return button(page, 'Xem chung') },
  join: async page => {
    const movie = { slug, title: 'Gia Đình Quái Vật 1', poster: room.poster }
    await page.route('**/api/rooms/PHIM26/preview', route => route.fulfill({ json: { ...room, movie }, headers: { 'access-control-allow-origin': '*' } }))
    await site('/watch-party/PHIM26')(page); return page.getByRole('button', { name: /^Ẩn danh/ })
  },
  seat: async page => {
    await site('/watch-party/demo-3d')(page); await page.locator('canvas').waitFor({ timeout: 120000 })
    const seat = page.getByRole('button', { name: 'Ghế C2, còn trống', exact: true }); await seat.click(); return seat
  },
  'kara-pick': async page => { await member('karaoke')(page); return page.getByLabel('Tìm bài hát hoặc dán link YouTube', { exact: true }) },
  'kara-sing': async page => { await member('karaoke')(page); return button(page, 'Bật mic') },
  'kara-duet': async page => { await member('karaoke-duet')(page); return button(page, 'Đồng ý') },
  'colour-open': async page => { await tier('/', 'default')(page); return page.getByRole('button', { name: /giao diện|màu/i }).locator('visible=true').first() },
  'colour-pick': async page => { await tier('/', 'neon')(page); await page.waitForTimeout(3000); await page.getByRole('button', { name: /giao diện|màu/i }).locator('visible=true').first().click(); return page.getByRole('radio', { name: 'Neon' }) },
  'colour-done': async page => { await tier('/pricing', 'classic')(page); return button(page, 'Theo tháng') },
  'card-share': async page => { await member('share')(page); await button(page, /Thẻ điện ảnh/).click(); return page.locator('[class*=exportActions] button').last() },
  'mood-tap': async page => { await site('/ai-recommender')(page); return page.getByRole('link', { name: 'Cười cho đỡ mệt' }) },
  'mood-write': async page => { await member('discovery')(page); const box = page.getByLabel('Tả phim bạn muốn xem'); await box.fill('Phim hài dưới 100 phút, không kinh dị'); return box },
  'mood-found': async page => { await member('discovery')(page); await page.getByLabel('Tả phim bạn muốn xem').fill('Phim hài dưới 100 phút, không kinh dị'); await button(page, 'Tìm phim').click(); const first = page.locator('ol > li').first(); await first.waitFor({ timeout: 60000 }); return first },
  'night-make': async page => { await member('nights')(page); const name = page.locator('aside input').first(); await name.fill('Tối phim thứ bảy'); return name },
  'night-vote': async page => { await member('night-vote')(page); return button(page, 'Muốn xem') },
  'night-done': async page => { await member('night-done')(page); return page.getByText('Phim đã chốt:') },
  'remote-pair': async page => { await member('remote')(page); await page.getByLabel('Mã phòng').fill('PHIM26'); await page.getByLabel('Mã ghép điện thoại').fill('7K2M9Q'); return button(page, 'Ghép với màn hình') },
  'remote-on': async page => { await member('remote-on')(page); return button(page, 'Phát/Dừng') },
  'stats-days': async page => { await member('stats')(page); return page.getByRole('heading', { name: 'Lịch xem phim' }) },
  'stats-genre': async page => { await member('stats')(page); return page.getByRole('heading', { name: 'Thể loại hay xem' }) },
}

/** The ring's cards: a phone with the real screen on a coloured ground. Two features show themselves instead. */
const covers = { karaoke: ['kara-sing', '#ff4f9a', '#5b1bb5'], 'tam-trang': ['mood-tap', '#ffb057', '#c2264b'], 'nhom-phim': ['night-vote', '#42d6a4', '#0f4f8a'], 'dieu-khien': ['remote-on', '#5db4ff', '#2a2fb0'], 'gu-phim': ['stats-genre', '#d98bff', '#3b1a8f'], 'doi-mau': ['colour-pick'] }
// The accents of the six site themes, for the one cover that is about them.
const stripes = ['#d948ef', '#dca347', '#52a3fa', '#16dfc1', '#9a89fa', '#a9c44f'].map((colour, i) => `<polygon points="${i * 130},0 ${i * 130 + 131},0 ${i * 130 - 19},800 ${i * 130 - 150},800" fill="${colour}"/>`).join('')
const WIDTH = 600, HEIGHT = 800
const out = id => path.join(root, `public/tour/cover-${id}.webp`)
const save = (image, id) => image.webp({ quality: 82 }).toFile(out(id)).then(() => console.log('cover', id))

async function takeCovers(browser) {
  for (const [id, [shot, from, to]] of Object.entries(covers)) {
    const w = 420, h = Math.round(w * 720 / 390), frame = 10
    const mask = Buffer.from(`<svg width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="38"/></svg>`)
    const screen = await sharp(path.join(root, `public/tour/${shot}-mobile.webp`)).resize(w, h).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer()
    const phone = await sharp({ create: { width: w + frame * 2, height: h + frame * 2, channels: 4, background: '#0000' } })
      .composite([{ input: Buffer.from(`<svg width="${w + frame * 2}" height="${h + frame * 2}"><rect width="100%" height="100%" rx="48" fill="#05060a"/></svg>`) }, { input: screen, left: frame, top: frame }]).png().toBuffer()
    const turned = await sharp(phone).rotate(-7, { background: '#0000' }).png().toBuffer(), size = await sharp(turned).metadata()
    const ground = Buffer.from(`<svg width="${WIDTH}" height="${HEIGHT}"><defs><linearGradient id="g" x2="0.6" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>${from ? '<rect width="100%" height="100%" fill="url(#g)"/>' : stripes}</svg>`)
    const left = Math.round((WIDTH - size.width) / 2), top = 70
    await save(sharp(ground).composite([{ input: await sharp(turned).extract({ left: Math.max(0, -left), top: 0, width: Math.min(WIDTH, size.width), height: Math.min(HEIGHT - top, size.height) }).png().toBuffer(), left: Math.max(0, left), top }]), id)
  }
  const visit = async url => {
    const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, locale: 'vi-VN' }), page = await context.newPage()
    await page.goto(base + url, { waitUntil: 'domcontentloaded', timeout: 120000 }); await page.waitForTimeout(14000)
    await page.addStyleTag({ content: 'nextjs-portal,header,[class*=caption],[class*=shade],.site-bar,nav{display:none!important}' })
    return page
  }
  const room3d = await visit('/gioi-thieu#rap-3d')
  await room3d.evaluate(() => window.scrollTo({ top: innerHeight * 0.95, behavior: 'instant' })); await room3d.waitForTimeout(4000)
  await save(sharp(await room3d.screenshot()).modulate({ brightness: 1.35 }), 'rap-3d'); await room3d.context().close()
  const card = await visit('/gioi-thieu#the-thanh-vien'), stage = card.locator('[class*=cardStage]')
  await stage.evaluate(element => { element.style.cssText = 'position:fixed;inset:0;height:100vh;z-index:99;background:linear-gradient(160deg,#ffd479,#a62ce2 60%,#2a1b4a)' }); await card.waitForTimeout(6000)
  await save(sharp(await card.screenshot()), 'the-thanh-vien'); await card.context().close()
}

async function memberServer() {
  const html = await (await fetch(base + '/gioi-thieu')).text()
  const css = [...html.matchAll(/href="(\/_next\/static\/css\/app\/layout\.css[^"]*)"/g)][0][1]
  const stubs = path.join(fixture, 'stubs.jsx').replaceAll('\\', '/')
  const defaults = { 'next/link': 'Link', '@/components/AppLink': 'Link', 'next/image': 'Image', 'next/dynamic': 'dynamic' }
  const named = ['next/navigation', 'socket.io-client', 'livekit-client', '@/lib/firebase', '@/components/auth/AuthProvider', '@/components/monetization/MonetizationProvider', '@/components/monetization/MonetizationLink', '@/hooks/useMonetizationSignal', '@/hooks/useKaraokeLibrary', '@/hooks/useRemoteHandset']
  const { createServer } = await import('vite')
  const server = await createServer({
    root: fixture, configFile: false, logLevel: 'error', esbuild: { jsx: 'automatic' }, cacheDir: path.join(root, 'node_modules/.vite-tour'),
    define: { 'process.env.NODE_ENV': '"development"', 'process.env.NEXT_PUBLIC_WATCH_PARTY_SOCKET_URL': '"http://localhost:4001"', 'process.env.NEXT_PUBLIC_WATCH_PARTY_API_URL': '"http://localhost:4001"'},
    plugins: [{
      name: 'tour-stand-ins', enforce: 'pre',
      resolveId(id) { if (id.startsWith('default:')) return '\0' + id; if (id === '/main.jsx') return path.join(fixture, 'main.jsx') },
      load(id) { if (id.startsWith('\0default:')) return `export { ${defaults[id.slice(9)]} as default } from ${JSON.stringify(stubs)}` },
      configureServer(vite) {
        vite.middlewares.use((request, response, next) => {
          if (!request.url.startsWith('/?v=')) return next()
          response.setHeader('Content-Type', 'text/html')
          response.end(`<!doctype html><html lang="vi" class="dark"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="${css}"></head><body class="${/<body class="([^"]+)"/.exec(html)[1]}"><div id="root"></div><script>window.process={env:{}}</script><script type="module" src="/main.jsx"></script></body></html>`)
        })
      },
    }],
    optimizeDeps: { include: ['react', 'react-dom/client', '@radix-ui/react-dialog', '@radix-ui/react-slot', 'class-variance-authority', 'gsap', 'qrcode'] },
    resolve: { dedupe: ['react', 'react-dom'], alias: [...named.map(id => ({ find: id, replacement: stubs })), ...Object.keys(defaults).map(id => ({ find: id, replacement: `default:${id}` })), { find: /^@\//, replacement: root.replaceAll('\\', '/') + '/' }] },
    server: { host: '127.0.0.1', port: 4319, strictPort: true, proxy: { '/_next': base }, fs: { allow: [root] } },
  })
  await server.listen()
  return server
}

async function main() {
  const { chromium } = require(process.env.CINEMIND_PLAYWRIGHT_PATH || 'playwright')
  const server = await memberServer()
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'], ...(process.env.CINEMIND_CHROMIUM_PATH ? { executablePath: process.env.CINEMIND_CHROMIUM_PATH } : {}) })
  const index = path.join(root, 'components/tour/shots.json')
  const taken = JSON.parse(await fs.readFile(index, 'utf8').catch(() => '{}'))
  await fs.mkdir(path.join(root, 'public/tour'), { recursive: true })
  room.poster = (await (await fetch(`https://phimapi.com/phim/${slug}`)).json()).movie.poster_url
  for (const [name, open] of Object.entries(shots)) {
    if (only.length && !only.includes(name)) continue
    for (const [size, viewport] of [['desktop', { width: 1280, height: 800 }], ['mobile', { width: 390, height: 720 }]]) {
      // A fresh guest every time: no account and no real member can end up in a picture.
      const context = await browser.newContext({ viewport, deviceScaleFactor: size === 'mobile' ? 2 : 1.5, reducedMotion: 'reduce', locale: 'vi-VN', bypassCSP: true })
      const page = await context.newPage(); page.setDefaultTimeout(30000)
      page.on('pageerror', error => console.log(`  ${name} ${size}: ${error.message.slice(0, 200)}`))
      if (process.env.DEBUG) page.on('console', message => message.type() === 'error' && console.log('  ' + message.text().slice(0, 300)))
      try {
        const target = await open(page)
        await target.waitFor({ timeout: 30000 })
        await target.evaluate(element => element.scrollIntoView({ block: element.getBoundingClientRect().height > innerHeight ? 'start' : 'center', behavior: 'instant' }))
        await page.addStyleTag({ content: 'nextjs-portal,.online-clock{display:none!important}' })
        await page.waitForTimeout(3500)
        const box = await target.boundingBox()
        const file = `/tour/${name}-${size}.webp`
        await sharp(await page.screenshot()).webp({ quality: 80 }).toFile(path.join(root, 'public', file))
        taken[name] = { ...taken[name], [size]: { src: file, ...viewport, box: [box.x, box.y, box.width, box.height].map(Math.round) } }
        if (size === 'desktop') await sharp(path.join(root, 'public', file)).resize({ width: 480 }).webp({ quality: 72 }).toFile(path.join(root, `public/tour/${name}-thumb.webp`))
        await fs.writeFile(index, JSON.stringify(taken, null, 2) + '\n')
        console.log(file, taken[name][size].box.join(' '))
      } catch (error) { console.log(`FAILED ${name} ${size}: ${error.message.split('\n')[0]}`); process.exitCode = 1; await page.screenshot({ path: path.join(require('node:os').tmpdir(), `tour-failed-${name}-${size}.png`) }).catch(() => {}) }
      await context.close()
    }
  }
  if (!only.length || only.includes('covers')) await takeCovers(browser)
  await browser.close(); await server.close()
}
main().catch(error => { console.error(error); process.exit(1) })
