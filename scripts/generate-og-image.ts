/**
 * Draws the landing page's link preview image (`public/og-image.png`, 1200 × 630),
 * used by Open Graph, Twitter cards and the JSON-LD in `welcome/index.html`.
 * Run with `npm run generate-og-image` after changing the logo or the tagline.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

import { chromium } from 'playwright'

import { houndSvg } from '../src/ui/brand/houndArt.ts'

const require = createRequire(import.meta.url)
const font = async (pkg: string, file: string) => (await readFile(join(dirname(require.resolve(`${pkg}/package.json`)), 'files', file))).toString('base64')

const display = await font('@fontsource-variable/fraunces', 'fraunces-latin-wght-normal.woff2')
const sans = await font('@fontsource-variable/space-grotesk', 'space-grotesk-latin-wght-normal.woff2')

const html = `<!doctype html><html><head><style>
@font-face { font-family: Display; src: url(data:font/woff2;base64,${display}) format('woff2'); font-weight: 100 900; }
@font-face { font-family: Sans; src: url(data:font/woff2;base64,${sans}) format('woff2'); font-weight: 300 700; }
html, body { margin: 0; }
body { width: 1200px; height: 630px; display: flex; align-items: center; gap: 64px; padding: 0 88px; box-sizing: border-box;
  background: radial-gradient(circle at 18% 30%, #2a1f5c 0, transparent 55%), radial-gradient(circle at 90% 90%, #3b1638 0, transparent 50%), #0a0d1c;
  color: #eef0ff; font-family: Sans, sans-serif; }
.logo { width: 340px; height: 340px; flex: none; filter: drop-shadow(0 30px 60px rgb(219 39 119 / 45%)); }
.logo svg { width: 100%; height: 100%; }
h1 { font-family: Display, serif; font-size: 104px; line-height: 1; margin: 0 0 18px; letter-spacing: -2px; }
p { font-size: 40px; line-height: 1.2; margin: 0 0 30px; color: #cbd5e1; }
.tag { display: inline-block; font-size: 26px; font-weight: 600; color: #0a0d1c; background: #a3e635; border-radius: 999px; padding: 10px 22px; }
</style></head><body>
<div class="logo">${houndSvg({ background: 'rounded' })}</div>
<div><h1>Readhound</h1><p>Your reading, sniffed out.<br>Track books, goals and stats.</p><span class="tag">Free · No account · Works offline</span></div>
</body></html>`

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  await page.setContent(html)
  await page.evaluate('document.fonts.ready')
  await writeFile(new URL('../public/og-image.png', import.meta.url), await page.screenshot({ type: 'png' }))
} finally {
  await browser.close()
}
