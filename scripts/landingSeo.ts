/**
 * Search engine support for the landing page (design doc, Landing page > Search engines):
 *
 * - Prerendering: at build time the landing page is rendered to static HTML
 *   inside `<div id="landing">`, so crawlers and link previews read every
 *   chapter without running JavaScript. `src/landing/main.tsx` still mounts
 *   with `createRoot`, which replaces that markup (no hydration, so Zico's
 *   time-of-day and December outfits never cause a mismatch).
 * - FAQPage JSON-LD built from the questions in `src/landing/copy.ts`, so the
 *   structured data always matches the visible answers.
 * - Absolute URLs: `__SITE_URL__` in `welcome/index.html` (canonical, Open Graph,
 *   JSON-LD) becomes the site's public address.
 * - `sitemap.xml` at the base path, listing the landing page (the app shell is
 *   `noindex`, see `index.html`), and
 *   `robots.txt` pointing to it when the site is served from a host root
 *   (crawlers only read robots.txt there).
 *
 * The public address is `SITE_URL` when set, otherwise https://readhound.app
 * plus the base path.
 */
import type { ReactNode } from 'react'
import { createServer, type Plugin, type ResolvedConfig } from 'vite'

import { landing } from '../src/landing/copy.ts'

const SITE_ORIGIN = 'https://readhound.app'
const MOUNT = '<div id="landing"></div>'

export function siteUrl(base: string): string {
  const url = process.env.SITE_URL ?? `${SITE_ORIGIN}${base}`
  return url.endsWith('/') ? url : `${url}/`
}

export function sitemap(site: string, lastmod: string): string {
  // Only the landing page: the app shell at the root is marked noindex (index.html).
  const pages = [`${site}welcome/`]
  const urls = pages.map((loc) => `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
}

export function robots(site: string): string {
  // The text recognition models under /ocr/ are megabytes of binary data with nothing to index.
  return `User-agent: *\nAllow: /\nDisallow: /ocr/\n\nSitemap: ${site}sitemap.xml\n`
}

/** FAQPage structured data for the questions shown on the landing page, as a `<script>` tag. */
export function faqJsonLd(items: readonly { q: string; a: string }[]): string {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({ '@type': 'Question', name: item.q, acceptedAnswer: { '@type': 'Answer', text: item.a } })),
  }
  return `<script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`
}

/** Renders the landing page to an HTML string with a throwaway Vite SSR server. */
async function renderLanding(config: ResolvedConfig): Promise<string> {
  const server = await createServer({
    configFile: false,
    root: config.root,
    base: config.base,
    logLevel: 'error',
    resolve: { alias: config.resolve.alias },
    define: config.define,
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  try {
    // React itself stays external, so these are the same copies the page module uses.
    const { renderToString } = await import('react-dom/server')
    const { createElement } = await import('react')
    const { LandingPage } = (await server.ssrLoadModule('/src/landing/LandingPage.tsx')) as { LandingPage: () => ReactNode }
    return renderToString(createElement(LandingPage))
  } finally {
    await server.close()
  }
}

export function landingSeoPlugin(): Plugin {
  let config: ResolvedConfig
  return {
    name: 'readhound-landing-seo',
    configResolved(resolved) {
      config = resolved
    },
    transformIndexHtml: {
      order: 'pre',
      async handler(html, ctx) {
        if (!html.includes(MOUNT)) return html
        const withUrls = html.replaceAll('__SITE_URL__', siteUrl(config.base)).replace('</head>', `    ${faqJsonLd(landing.faq.items)}\n  </head>`)
        // The dev server keeps the empty mount so editing stays fast.
        if (config.command !== 'build' || ctx.server) return withUrls
        const markup = await renderLanding(config)
        return withUrls.replace(MOUNT, `<div id="landing">${markup}</div>`)
      },
    },
    generateBundle() {
      if (config.build.ssr) return
      const site = siteUrl(config.base)
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap(site, new Date().toISOString().slice(0, 10)) })
      if (config.base === '/') this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots(site) })
    },
  }
}
