import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(path.join(process.cwd(), 'package.json'));

const SITE_ORIGIN = 'https://growthmarketingservice.com';
const SITE_NAME = 'Growth Marketing Agency';
const DEFAULT_LOGO = `${SITE_ORIGIN}/assets/images/growth-logo.png`;

const ROOT_DIR = process.cwd();
const DIST_DIR = path.join(ROOT_DIR, 'dist', 'growth-marketing-angular', 'browser');
const SNAPSHOT_FILE = path.join(ROOT_DIR, 'src', 'app', 'core', 'data', 'published-blogs.snapshot.ts');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};

export function readSnapshotPosts(snapshotFile = SNAPSHOT_FILE) {
  if (!fs.existsSync(snapshotFile)) {
    return [];
  }
  const raw = fs.readFileSync(snapshotFile, 'utf8');
  const match = raw.match(/PUBLISHED_BLOGS_SNAPSHOT:\s*RawSheetBlogRecord\[\]\s*=\s*(\[[\s\S]*\]);/);
  if (!match?.[1]) {
    return [];
  }
  try {
    const parsed = JSON.parse(match[1]);
    return Array.isArray(parsed)
      ? parsed.filter(p => String(p?.status ?? '').toLowerCase() === 'published' && p?.slug && p?.title)
      : [];
  } catch {
    return [];
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/'/g, '&#39;');
}

function buildOrganizationSchema() {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${SITE_ORIGIN}/#organization`,
        name: SITE_NAME,
        url: `${SITE_ORIGIN}/`,
        logo: { '@type': 'ImageObject', url: DEFAULT_LOGO },
        description:
          'Digital marketing, Meta Ads, social media marketing, short-form video reels, creative design, and company website development for growing businesses.',
        hasOfferCatalog: {
          '@type': 'OfferCatalog',
          name: 'Digital Marketing & Website Services',
          itemListElement: [
            { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Social Media Marketing' } },
            { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Meta Ads' } },
            { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Video & Reels Production' } },
            { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Creative Design' } },
            { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Company Website Development' } }
          ]
        }
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE_ORIGIN}/#website`,
        url: `${SITE_ORIGIN}/`,
        name: SITE_NAME,
        publisher: { '@id': `${SITE_ORIGIN}/#organization` }
      }
    ]
  };
}

function renderFallbackParagraphs(content) {
  return String(content || '')
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map(block => block.trim())
    .filter(Boolean)
    .map(block => {
      const heading = block.match(/^#{1,3}\s+(.+)$/);
      if (heading) {
        return `<h2>${escapeHtml(heading[1])}</h2>`;
      }
      return `<p>${escapeHtml(block)}</p>`;
    })
    .join('\n');
}

/**
 * Pure-Node static fallback prerenderer used ONLY when Playwright Chromium is
 * unavailable in the CI build container (e.g., serverless build images without OS libs).
 */
export function renderStaticHtmlFallback(rawShellHtml, routePath, posts) {
  const navLinks = `<header><nav aria-label="Main navigation"><a href="/">Home</a> <a href="/about">About Us</a> <a href="/services">Services</a> <a href="/blog">Blog</a></nav></header>`;
  const footerHtml = `<footer><p>© ${new Date().getUTCFullYear()} ${SITE_NAME}</p><nav aria-label="Footer"><a href="/">Home</a> <a href="/about">About Us</a> <a href="/services">Services</a> <a href="/blog">Blog</a></nav></footer>`;

  let title = 'Growth Marketing Agency | Digital Marketing, Meta Ads & Website Development';
  let description =
    'Strategy-led digital marketing, Meta Ads, social media marketing, short-form reels, creative design, and company website development for growing businesses.';
  let canonical = `${SITE_ORIGIN}/`;
  let ogType = 'website';
  let mainInner = '';
  let extraSchema = '';

  if (routePath === '/') {
    const featuredLinks = posts
      .slice(0, 3)
      .map(p => `<article><h3><a href="/blog/${escapeAttr(p.slug)}">${escapeHtml(p.title)}</a></h3><p>${escapeHtml(p.excerpt)}</p></article>`)
      .join('');
    mainInner = `<section><h1>Marketing that Grows Your Business.</h1><p>${escapeHtml(description)}</p><a href="/services">Explore Services</a> <a href="/about">More About Us</a></section><section><h2>What We Do</h2><ul><li><a href="/services#social-media">Social Media Marketing</a></li><li><a href="/services#meta-ads">Meta Ads</a></li><li><a href="/services#video-reels">Video &amp; Reels Production</a></li><li><a href="/services#creative-design">Creative Design</a></li><li><a href="/services#website-development">Company Website Development</a></li></ul></section>${featuredLinks ? `<section><h2>Ideas worth sharing.</h2>${featuredLinks}</section>` : ''}`;
  } else if (routePath === '/about') {
    title = 'About Us | Growth Marketing Agency';
    description =
      'Meet Growth Marketing Agency—a creative digital marketing partner helping businesses build clear brand strategy, content, and lasting customer connections.';
    canonical = `${SITE_ORIGIN}/about`;
    mainInner = `<section><h1>People behind your brand's next chapter.</h1><p>${escapeHtml(description)}</p><p>We combine a fresh perspective, practical marketing expertise, and thoughtful creative work to help businesses grow with confidence.</p><a href="/services">Discover Our Services</a></section>`;
  } else if (routePath === '/services') {
    title = 'Digital Marketing & Website Services | Growth Marketing Agency';
    description =
      'Explore our five core services: Social Media Marketing, Meta Ads, Video & Reels Production, Creative Design, and Company Website Development.';
    canonical = `${SITE_ORIGIN}/services`;
    mainInner = `<section><h1>Creative ideas. Practical marketing.</h1><p>${escapeHtml(description)}</p><h2>Social Media Marketing</h2><h2>Meta Ads</h2><h2>Video &amp; Reels Production</h2><h2>Creative Design</h2><h2>Company Website Development</h2></section>`;
  } else if (routePath === '/blog') {
    title = 'Marketing Blog & Growth Insights | Growth Marketing Agency';
    description =
      'Practical insights on digital marketing, Meta Ads, social media planning, short-form video, creative design, and business websites.';
    canonical = `${SITE_ORIGIN}/blog`;
    const listHtml = posts
      .map(p => `<article><h3><a href="/blog/${escapeAttr(p.slug)}">${escapeHtml(p.title)}</a></h3><p>${escapeHtml(p.excerpt)}</p></article>`)
      .join('');
    mainInner = `<section><h1>Ideas to make your brand grow.</h1><p>${escapeHtml(description)}</p>${listHtml}</section>`;
  } else if (routePath.startsWith('/blog/')) {
    const slug = routePath.slice('/blog/'.length);
    const post = posts.find(p => p.slug === slug);
    if (post) {
      title = `${post.title} | Growth Marketing Agency`;
      description = post.seoDescription || post.excerpt || post.title;
      canonical = `${SITE_ORIGIN}/blog/${post.slug}`;
      ogType = 'article';
      const blogSchema = {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: post.title,
        description,
        url: canonical,
        mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
        articleSection: post.category || 'Marketing',
        author: { '@type': 'Organization', name: post.author || SITE_NAME },
        publisher: {
          '@type': 'Organization',
          '@id': `${SITE_ORIGIN}/#organization`,
          name: SITE_NAME,
          logo: { '@type': 'ImageObject', url: DEFAULT_LOGO }
        },
        ...(post.publishedAt && /^\d{4}-\d{2}-\d{2}/.test(post.publishedAt)
          ? { datePublished: post.publishedAt }
          : {})
      };
      extraSchema = `\n  <script type="application/ld+json" data-schema="blog-posting">${JSON.stringify(blogSchema)}</script>`;
      mainInner = `<article><nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/blog">Blog</a></nav><h1>${escapeHtml(post.title)}</h1><p>${escapeHtml(post.excerpt)}</p>${renderFallbackParagraphs(post.content)}<p><a href="/blog">All Blog Articles</a></p></article>`;
    }
  }

  const orgSchemaTag = `<script type="application/ld+json" data-schema="organization">${JSON.stringify(buildOrganizationSchema())}</script>${extraSchema}`;
  let html = rawShellHtml
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/i, `<meta name="description" content="${escapeAttr(description)}">`)
    .replace(/<link rel="canonical" href="[^"]*">/i, `<link rel="canonical" href="${escapeAttr(canonical)}">`)
    .replace(/<meta property="og:type" content="[^"]*">/i, `<meta property="og:type" content="${escapeAttr(ogType)}">`)
    .replace(/<meta property="og:url" content="[^"]*">/i, `<meta property="og:url" content="${escapeAttr(canonical)}">`)
    .replace(/<meta property="og:title" content="[^"]*">/i, `<meta property="og:title" content="${escapeAttr(title)}">`)
    .replace(/<meta property="og:description" content="[^"]*">/i, `<meta property="og:description" content="${escapeAttr(description)}">`)
    .replace(/<meta name="twitter:title" content="[^"]*">/i, `<meta name="twitter:title" content="${escapeAttr(title)}">`)
    .replace(/<meta name="twitter:description" content="[^"]*">/i, `<meta name="twitter:description" content="${escapeAttr(description)}">`)
    .replace('</head>', `  ${orgSchemaTag}\n</head>`)
    .replace('<app-root></app-root>', `<app-root>${navLinks}<main id="main">${mainInner}</main>${footerHtml}</app-root>`);

  return html;
}

function createStaticServer(rawShellHtml, distDir) {
  return http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    const candidate = path.join(distDir, decodeURIComponent(reqUrl.pathname));

    if (!candidate.startsWith(distDir)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      const ext = path.extname(candidate).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(candidate).pipe(res);
      return;
    }

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(rawShellHtml);
  });
}

async function prerenderWithPlaywright(rawShellHtml, routes, distDir) {
  const { chromium } = require('playwright');
  const server = createStaticServer(rawShellHtml, distDir);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const browser = await chromium.launch({ headless: true });

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addInitScript(() => {
      window.__GMS_PRERENDER__ = true;
    });
    await context.route('https://script.google.com/**', route => route.abort());
    await context.route('https://drive.google.com/**', route => route.abort());
    await context.route('https://lh3.googleusercontent.com/**', route => route.abort());

    const page = await context.newPage();

    for (const routePath of routes) {
      await page.goto(`${baseUrl}${routePath}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('main h1', { timeout: 10000 });
      await page.waitForSelector('link[rel="canonical"]', { state: 'attached', timeout: 5000 });

      if (routePath.startsWith('/blog/') && routePath !== '/blog') {
        await page.waitForFunction(
          () => {
            const h1 = document.querySelector('main h1')?.textContent?.trim() || '';
            return Boolean(h1) && h1 !== 'Loading article...';
          },
          { timeout: 10000 }
        );
      }

      await page.evaluate(
        () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      );

      const html = await page.content();

      if (!html.includes('rel="canonical"') || !html.includes('application/ld+json')) {
        throw new Error(`Prerendered HTML for ${routePath} is missing canonical or JSON-LD schema.`);
      }

      const outFile =
        routePath === '/'
          ? path.join(distDir, 'index.html')
          : path.join(distDir, routePath.replace(/^\//, ''), 'index.html');

      fs.mkdirSync(path.dirname(outFile), { recursive: true });
      fs.writeFileSync(outFile, html, 'utf8');
      console.log(`[seo:prerender] Generated (Playwright) ${path.relative(ROOT_DIR, outFile)}`);
    }

    await context.close();
  } finally {
    await browser.close();
    server.close();
  }
}

export async function runPrerender(distDir = DIST_DIR, snapshotFile = SNAPSHOT_FILE) {
  const indexFile = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexFile)) {
    throw new Error(`Missing build output at ${indexFile}. Run "npm run build" first.`);
  }

  const rawShellHtml = fs.readFileSync(indexFile, 'utf8');
  const posts = readSnapshotPosts(snapshotFile);
  const routes = ['/about', '/services', '/blog', ...posts.map(p => `/blog/${p.slug}`), '/'];

  try {
    await prerenderWithPlaywright(rawShellHtml, routes, distDir);
  } catch (err) {
    console.warn(
      `[seo:prerender] Playwright Chromium unavailable (${err.message}). Using pure-Node static HTML prerenderer.`
    );
    for (const routePath of routes) {
      const html = renderStaticHtmlFallback(rawShellHtml, routePath, posts);
      const outFile =
        routePath === '/'
          ? path.join(distDir, 'index.html')
          : path.join(distDir, routePath.replace(/^\//, ''), 'index.html');
      fs.mkdirSync(path.dirname(outFile), { recursive: true });
      fs.writeFileSync(outFile, html, 'utf8');
      console.log(`[seo:prerender] Generated (Fallback) ${path.relative(ROOT_DIR, outFile)}`);
    }
  }
}

const isMainModule =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  runPrerender().catch(err => {
    console.error('[seo:prerender] Fatal error:', err);
    process.exit(1);
  });
}
