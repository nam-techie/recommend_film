const fs = require('node:fs/promises')
const path = require('node:path')
const assert = require('node:assert/strict')
async function main() {
  const { chromium } = require(process.env.CINEMIND_PLAYWRIGHT_PATH || 'playwright')
  const output = path.resolve('.impeccable/review/cinema')
  await fs.mkdir(output, { recursive: true })
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'], ...(process.env.CINEMIND_CHROMIUM_PATH ? { executablePath: process.env.CINEMIND_CHROMIUM_PATH } : {}) })
  const errors = []
  try {
    for (const [name, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
      const page = await browser.newPage({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce' })
      page.on('pageerror', error => errors.push(error.message))
      const asset = page.waitForResponse(response => response.url().endsWith('cinema-chair.optimized.glb') && response.status() === 200, { timeout: 120000 })
      await page.goto(process.env.CINEMIND_CINEMA_URL || 'http://localhost:3000/watch-party/demo-3d', { waitUntil: 'domcontentloaded', timeout: 120000 })
      await page.getByRole('heading', { name: 'Chọn ghế của bạn' }).waitFor({ timeout: 120000 })
      await asset
      await page.locator('canvas').waitFor()
      await page.waitForTimeout(2500)
      await page.getByRole('button', { name: 'Ghế D4, còn trống', exact: true }).click()
      await page.screenshot({ path: path.join(output, `${name}.png`), fullPage: true })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${name} must not overflow horizontally`)
      await page.getByRole('button', { name: 'Ghế A1, Minh Anh', exact: true }).click()
      await page.getByText('Minh Anh đã chọn chỗ này').waitFor()
      assert.equal(await page.getByRole('button', { name: 'Chọn một ghế để tiếp tục', exact: true }).isDisabled(), true)
      await page.getByRole('button', { name: 'Ghế D4, còn trống', exact: true }).click()
      await page.getByRole('button', { name: 'Từ ghế', exact: true }).click()
      await page.waitForTimeout(200)
      await page.screenshot({ path: path.join(output, `${name}-seat.png`), fullPage: true })
      await page.getByRole('button', { name: 'Xác nhận ghế D4', exact: true }).click()
      await page.getByRole('heading', { name: 'Chỗ của bạn đã sẵn sàng' }).waitFor()
      await page.getByRole('button', { name: 'Room 3D · Quay lại rạp', exact: true }).click()
      await page.getByRole('button', { name: 'Ghế D4, của bạn', exact: true }).waitFor()
      await page.getByText('13/32 đã chọn').waitFor()
      console.log(`${name}: GLB loaded, no overflow, occupied rejected, seat confirmed, return preserved`)
      await page.close()
    }
    assert.deepEqual(errors, [])
    console.log('SCREENSHOTS ' + output)
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
