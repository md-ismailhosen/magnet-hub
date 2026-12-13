import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import tailwindcss from '@tailwindcss/vite'

const publicRoutes = [
  '/',
  '/about',
  '/courses',
  '/success-stories',
  '/contact',
  '/payment-guide',
  '/privacy-policy',
  '/terms',
  '/catalog',
  '/blog',
]

function normalizeSiteUrl(value) {
  if (!value) return ''

  const parsed = new URL(value)
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('VITE_SITE_URL must use HTTP or HTTPS.')
  }
  return parsed.origin
}

function createSitemap(siteUrl) {
  const entries = publicRoutes
    .map((route) => `  <url><loc>${siteUrl}${route}</loc></url>`)
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`
}

function createRobots(siteUrl) {
  const sitemapLine = siteUrl
    ? `Sitemap: ${siteUrl}/sitemap.xml`
    : '# Set VITE_SITE_URL to publish the sitemap location.'
  return `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /student/\nDisallow: /learn/\nDisallow: /checkout/\n${sitemapLine}\n`
}

function attachSeoMiddleware(server, siteUrl) {
  server.middlewares.use((request, response, next) => {
    const pathname = request.url?.split('?')[0]
    if (pathname !== '/robots.txt' && pathname !== '/sitemap.xml') return next()

    const requestOrigin = `${request.headers['x-forwarded-proto'] || 'http'}://${request.headers.host || 'localhost'}`
    const origin = siteUrl || new URL(requestOrigin).origin
    response.setHeader('Cache-Control', 'no-store')

    if (pathname === '/robots.txt') {
      response.setHeader('Content-Type', 'text/plain; charset=utf-8')
      response.end(createRobots(origin))
      return
    }

    response.setHeader('Content-Type', 'application/xml; charset=utf-8')
    response.end(createSitemap(origin))
  })
}

function seoFilesPlugin(siteUrl) {
  return {
    name: 'magnethub-seo-files',
    configureServer(server) {
      attachSeoMiddleware(server, siteUrl)
    },
    configurePreviewServer(server) {
      attachSeoMiddleware(server, siteUrl)
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: createRobots(siteUrl) })
      if (!siteUrl) {
        this.warn('VITE_SITE_URL is unset; sitemap.xml is served in development but omitted from production output.')
        return
      }
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: createSitemap(siteUrl) })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const siteUrl = normalizeSiteUrl(env.VITE_SITE_URL?.trim())
  return {
    plugins: [react(), tailwindcss(), seoFilesPlugin(siteUrl)],
    server: {
      host: true,
      allowedHosts: true,
      strictPort: false,
    },
  }
})
