/**
 * Search engine support for the landing page (design doc, Landing page > Search engines):
 *
 * - Prerendering: at build time the landing page is rendered to static HTML
 *   inside `<div id="landing">`, so crawlers and link previews read every
 *   chapter without running JavaScript. `src/landing/main.tsx` still mounts
 *   with `createRoot`, which replaces that markup (no hydration, so Zico's
 *   time-of-day and December outfits never cause a mismatch).
 * - Absolute URLs: `__SITE_URL__` in `welcome/index.html` (canonical, Open Graph,
 *   JSON-LD) becomes the site's public address.
 * - `sitemap.xml` at the base path, listing the landing page and the app, and
 *   `robots.txt` pointing to it when the site is served from a host root
 *   (crawlers only read robots.txt there).
 *
 * The public address is `SITE_URL` when set, otherwise https://readhound.app
 * plus the base path.
 */
import type { ReactNode } from 'react'
import { createServer, type Plugin, type ResolvedConfig } from 'vite'

const SITE_ORIGIN = 'https://readhound.app'
const MOUNT = '<div id="landing"></div>'

export function siteUrl(base: string): string {
  const url = process.env.SITE_URL ?? `${SITE_ORIGIN}${base}`
  return url.endsWith('/') ? url : `${url}/`
}

export function sitemap(site: string, lastmod: string): string {
  const pages = [`${site}welcome/`, site]
  const urls = pages.map((loc) => `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
}

export function robots(site: string): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${site}sitemap.xml\n`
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
        const withUrls = html.replaceAll('__SITE_URL__', siteUrl(config.base))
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
