/* Isolated browser QA of the actual components. Never reads credentials or
   production accounts. Run with CINEMIND_PLAYWRIGHT_PATH pointing at Playwright. */
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const http = require('node:http')
const esbuild = require('esbuild')
const sharp = require('sharp')
const postcss = require('postcss')
const tailwind = require('tailwindcss')

async function main() {
  const { chromium } = require(process.env.CINEMIND_PLAYWRIGHT_PATH || 'playwright')
  const output = fs.mkdtempSync(path.join(os.tmpdir(), 'cinemind-card-qa-'))
  console.log('ARTIFACTS ' + output)
  const image = async (title, color) => 'data:image/png;base64,' + (await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="360" height="540"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${color}"/><stop offset="1" stop-color="#101020"/></linearGradient></defs><rect width="360" height="540" fill="url(#g)"/><circle cx="220" cy="220" r="130" fill="#fff" opacity=".1"/><text x="28" y="380" fill="#fff" font-size="34" font-family="Arial">${title}</text></svg>`)).png().toBuffer()).toString('base64')
  const fixture = {
    profile: { displayName: 'Nam Phương', username: 'namphuong', createdAt: 1700000000000, favoriteGenres: ['Tình cảm', 'Tài liệu', 'Khoa học viễn tưởng'] },
    plan: 'ultra', range: '30d', analytics: { available: false, collectedFrom: null, qualifiedViews: 0, watchHours: 0, completionRate: 0 },
    activity: { moviesOpened: 14, episodesWatched: 20, watchHours: .7, source: 'legacy_resume' },
    favoriteMovies: await Promise.all(['Moonlight', 'Arrival', 'Cinema'].map(async (title, i) => ({ movieSlug: 'film-' + i, title, poster: await image(title, ['#734975', '#386d81', '#956145'][i]) }))), mediaUploadEnabled: false,
  }
  const entry = `import React from 'react'; import {createRoot} from 'react-dom/client'; import {ShareCardBuilder} from './components/account/ShareCardBuilder'; import {GithubRepoControl} from './components/GithubRepoControl'; window.fetch=async(url,init)=> { if(String(url).includes('/context')) return new Response(JSON.stringify(${JSON.stringify(fixture)}),{status:200}); throw Error('Unexpected request in visual fixture'); }; createRoot(document.getElementById('root')).render(<main style={{padding:24,fontFamily:'system-ui'}}><header style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><h1>CineMind · UI fixture</h1><GithubRepoControl/></header><div style={{paddingTop:100}}><ShareCardBuilder/></div></main>);`
  const build = await esbuild.build({ stdin: { contents: entry, loader: 'tsx', resolveDir: process.cwd() }, bundle: true, write: false, outdir: output, jsx: 'automatic', define: { 'process.env.NODE_ENV': '"development"' }, plugins: [{ name: 'ui-only-stubs', setup(build) {
    build.onResolve({ filter: /^(@\/lib\/firebase|next\/navigation)$/ }, args => ({ path: args.path, namespace: 'stub' }))
    build.onLoad({ filter: /.*/, namespace: 'stub' }, args => ({ contents: args.path === 'next/navigation' ? 'export const usePathname=()=>"/account";' : 'export const auth={currentUser:{getIdToken:async()=>"fixture-only"}};', loader: 'js' }))
  } }] })
  const css = await postcss([tailwind({ config: path.resolve('tailwind.config.ts') })]).process(fs.readFileSync('app/globals.css', 'utf8'), { from: path.resolve('app/globals.css') })
  const js = build.outputFiles.find(file => file.path.endsWith('.js')).text
  const style = css.css + '\n:root{--font-sans:Arial;--font-display:Arial;--font-mono:Consolas}body{font-family:Arial,system-ui,sans-serif}\n' + (build.outputFiles.find(file => file.path.endsWith('.css'))?.text || '')
  let starPosts = 0
  const server = http.createServer((req, res) => {
    if (req.url === '/api/github/star/start') {
      if (req.method === 'POST') starPosts += 1
      res.setHeader('Content-Type', 'text/html')
      res.end('<!doctype html><title>Local Star fixture</title><p>No GitHub request was sent.</p>')
      return
    }
    res.setHeader('Content-Type', req.url === '/fixture.js' ? 'text/javascript' : req.url === '/fixture.css' ? 'text/css' : 'text/html')
    res.end(req.url === '/fixture.js' ? js : req.url === '/fixture.css' ? style : '<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>')
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  let browser
  try {
    browser = await chromium.launch({ headless: true, ...(process.env.CINEMIND_CHROMIUM_PATH ? { executablePath: process.env.CINEMIND_CHROMIUM_PATH } : {}) })
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    const base = 'http://127.0.0.1:' + server.address().port
    for (const [width, height] of [[390,844], [390,600], [768,1024], [1024,768], [1280,720], [1440,900], [844,390]]) {
      await page.setViewportSize({ width, height })
      await page.goto(base)
      await page.getByRole('button', { name: 'Tạo thẻ chia sẻ', exact: true }).click()
      await page.locator('[aria-label="Xem trước thẻ"] svg').waitFor()
      await page.screenshot({ path: path.join(output, `card-${width}x${height}.png`), animations: 'disabled' })
      if (width === 1280) {
        const stack = page.locator('.poster-stack')
        await stack.focus()
        await page.keyboard.press('Enter')
        if (await stack.getAttribute('data-expanded') !== 'true') throw Error('Poster keyboard toggle failed')
        await page.keyboard.press('Space')
        if (await stack.getAttribute('data-expanded') !== 'false') throw Error('Poster collapse failed')
        const svg = await page.locator('[aria-label="Xem trước thẻ"] svg').evaluate(el => el.outerHTML)
        await sharp(Buffer.from(svg)).png().toFile(path.join(output, 'portrait-export.png'))
      }
      if (await page.getByRole('button', { name: 'Tùy chỉnh', exact: true }).isVisible()) await page.getByRole('button', { name: 'Tùy chỉnh', exact: true }).click()
      for (const tab of ['Thiết kế', 'Nội dung', 'Phim']) {
        await page.getByRole('button', { name: tab, exact: true }).click()
        const problems = await page.getByRole('dialog').evaluate(dialog => {
          const bounds = dialog.getBoundingClientRect()
          const issues = []
          if (bounds.top < -.5 || bounds.bottom > innerHeight + .5 || bounds.left < -.5 || bounds.right > innerWidth + .5) issues.push('dialog exceeds viewport')
          if (dialog.scrollHeight > dialog.clientHeight + 1) issues.push('dialog scrolls')
          const panel = dialog.querySelector('[aria-label="Tùy chỉnh thẻ"]')
          if (panel && panel.getClientRects().length) {
            const footerTop = dialog.querySelector('footer').getBoundingClientRect().top
            for (const control of panel.querySelectorAll('button')) {
              const rect = control.getBoundingClientRect()
              if (rect.width && rect.height && rect.bottom > footerTop + 1) issues.push('clipped control: ' + control.textContent)
            }
          }
          return issues
        })
        if (problems.length) throw Error(`${width}x${height}/${tab}: ${problems.join('; ')}`)
      }
      await page.getByRole('button', { name: 'Thiết kế', exact: true }).click()
      await page.getByRole('button', { name: 'Thử một góc ảnh khác', exact: true }).click()
      await page.getByRole('button', { name: 'Story', exact: true }).click()
      if (width === 1280) {
        const svg = await page.locator('[aria-label="Xem trước thẻ"] svg').evaluate(el => el.outerHTML)
        await sharp(Buffer.from(svg)).png().toFile(path.join(output, 'story-export.png'))
      }
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: 'GitHub CineMind' }).focus()
      await page.keyboard.press('ArrowDown')
      await page.getByRole('menuitem', { name: /Star trên GitHub/ }).waitFor()
      await page.waitForFunction(() => document.activeElement?.textContent?.includes('Ủng hộ CineMind'))
      await page.keyboard.press('ArrowDown')
      await page.waitForFunction(() => document.activeElement?.textContent?.includes('Xem repository'))
      if (!await page.getByRole('menuitem', { name: 'Xem repository' }).evaluate(el => el === document.activeElement)) throw Error('Menu keyboard focus failed')
      await page.screenshot({ path: path.join(output, `github-${width}x${height}.png`), animations: 'disabled' })
      if (width === 1280) {
        const popupPromise = page.waitForEvent('popup')
        await page.getByRole('menuitem', { name: /Star trên GitHub/ }).click()
        const popup = await popupPromise
        await popup.waitForLoadState()
        if (starPosts !== 1) throw Error('Star must submit POST exactly once')
        await popup.close()
      }
      await page.keyboard.press('Escape')
      console.log(`PASS ${width}x${height}: all panels fit, Story + shuffle, menu keyboard/Escape`)
    }
    if (errors.length) throw Error(errors.join('\n'))
    console.log('ARTIFACTS ' + output)
  } finally { await browser?.close(); await new Promise(resolve => server.close(resolve)) }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
