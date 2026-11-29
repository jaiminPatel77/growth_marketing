import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(path.join(process.cwd(), 'package.json'));

export const SITE_ORIGIN = 'https://growthmarketingservice.com';
const SITE_NAME = 'Growth Marketing Agency';
const DEFAULT_LOGO = `${SITE_ORIGIN}/assets/images/growth-logo.png`;

const ROOT_DIR = process.cwd();
const DIST_DIR = path.join(ROOT_DIR, 'dist', 'growth-marketing-angular', 'browser');
const SNAPSHOT_FILE = path.join(ROOT_DIR, 'src', 'app', 'core', 'data', 'published-blogs.snapshot.ts');

const CORE_SERVICES = [
  {
    id: 'social-media',
    name: 'Social Media Marketing',
    tagline: 'Show up consistently. Build stronger connections.',
    summary:
      'Your audience deserves content worth stopping for. We help shape a recognizable brand voice across social platforms with thoughtful planning, engaging creative, and consistent publishing.'
  },
  {
    id: 'meta-ads',
    name: 'Meta Ads',
    tagline: 'Reach the people who matter to your business.',
    summary:
      'Thoughtful Facebook and Instagram campaigns can help you reach potential customers. We focus on a clear message, well-crafted creative, and disciplined testing.'
  },
  {
    id: 'video-reels',
    name: 'Video & Reels Production',
    tagline: 'Stories that are made to be watched.',
    summary:
      'Turn ideas, business moments, and brand messages into short-form videos designed to hold attention and feel genuinely human.'
  },
  {
    id: 'creative-design',
    name: 'Creative Design',
    tagline: 'Give your brand a look people remember.',
    summary:
      'Strong design communicates before a single word is read. We make visual creatives that feel consistent and memorable across every channel.'
  },
  {
    id: 'website-development',
    name: 'Company Website Development',
    tagline: 'Showcase your brand. Convert visitors into customers.',
    summary:
      'We design and develop modern, responsive company websites that showcase your brand, explain your services, build trust, and turn visitors into genuine enquiries.'
  }
];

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

export function getPrerenderOutputPath(distDir, routePath) {
  return routePath === '/'
    ? path.join(distDir, 'index.html')
    : path.join(distDir, routePath.replace(/^\//, ''), 'index.html');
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

export function resolveSocialImageUrl(rawUrl) {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) {
    return DEFAULT_LOGO;
  }
  if (trimmed.startsWith('/assets/')) {
    return `${SITE_ORIGIN}${trimmed}`;
  }
  if (trimmed.startsWith('assets/')) {
    return `${SITE_ORIGIN}/${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return DEFAULT_LOGO;
    }
    const host = parsed.hostname.toLowerCase();
    const isDriveHost =
      host === 'drive.google.com' ||
      host === 'docs.google.com' ||
      host === 'lh3.googleusercontent.com';
    if (isDriveHost) {
      const pathMatch = parsed.pathname.match(/\/d\/([a-zA-Z0-9_-]{10,80})/);
      const driveId = pathMatch?.[1] || parsed.searchParams.get('id')?.trim();
      if (driveId && /^[a-zA-Z0-9_-]{10,80}$/.test(driveId)) {
        return `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveId)}&sz=w1200`;
      }
    }
    return parsed.toString();
  } catch {
    return DEFAULT_LOGO;
  }
}

function formatPublishedDateLabel(rawDate) {
  const value = String(rawDate ?? '').trim();
  if (!value) {
    return '';
  }
  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) {
    return value;
  }
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC'
  }).format(new Date(timestamp));
}

function formatInlineTokensHtml(text) {
  const raw = String(text ?? '');
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let result = '';
  let lastIndex = 0;

  for (const match of raw.matchAll(tokenRegex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      result += escapeHtml(raw.slice(lastIndex, idx));
    }
    const segment = match[0];
    if (segment.startsWith('**') && segment.endsWith('**') && segment.length > 4) {
      result += `<strong>${escapeHtml(segment.slice(2, -2))}</strong>`;
    } else if (segment.startsWith('`') && segment.endsWith('`') && segment.length > 2) {
      result += `<code>${escapeHtml(segment.slice(1, -1))}</code>`;
    } else if (segment.startsWith('*') && segment.endsWith('*') && segment.length > 2) {
      result += `<em>${escapeHtml(segment.slice(1, -1))}</em>`;
    } else {
      result += escapeHtml(segment);
    }
    lastIndex = idx + segment.length;
  }

  if (lastIndex < raw.length) {
    result += escapeHtml(raw.slice(lastIndex));
  }
  return result;
}

function isLikelyPlainTextHeading(text, lineCount) {
  if (lineCount !== 1) {
    return false;
  }
  const trimmed = text.trim();
  if (trimmed.length < 6 || trimmed.length > 85) {
    return false;
  }
  if (trimmed.startsWith('<') || /[.;,]$/.test(trimmed)) {
    return false;
  }
  if (/\.\s+[A-Z]/.test(trimmed)) {
    return false;
  }
  return true;
}

function renderArticleBlocksHtml(content, sections) {
  const normalized = String(content || '')
    .replace(/\r\n/g, '\n')
    .trim();

  if (!normalized && Array.isArray(sections) && sections.length > 0) {
    return sections
      .map(sec => {
        const heading = sec?.heading?.trim() ? `<h3>${formatInlineTokensHtml(sec.heading.trim())}</h3>` : '';
        const para = sec?.paragraph?.trim() ? `<p>${formatInlineTokensHtml(sec.paragraph.trim())}</p>` : '';
        return `${heading}${para}`;
      })
      .filter(Boolean)
      .join('\n');
  }

  if (!normalized) {
    return '';
  }

  const rawBlocks = [];
  let paragraphLines = [];
  let listItems = [];

  const flushParagraph = () => {
    if (paragraphLines.length > 0) {
      const joined = paragraphLines.join(' ').trim();
      if (joined) {
        rawBlocks.push({ kind: 'paragraph', lineCount: paragraphLines.length, text: joined });
      }
      paragraphLines = [];
    }
  };

  const flushList = () => {
    if (listItems.length > 0) {
      rawBlocks.push({ kind: 'list', items: listItems });
      listItems = [];
    }
  };

  for (const rawLine of normalized.split('\n')) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      rawBlocks.push({
        kind: 'heading',
        level: headingMatch[1].length <= 2 ? 2 : 3,
        text: headingMatch[2].trim()
      });
      continue;
    }

    const listMatch = line.match(/^(?:[-*+•]|\d+[.)])\s+(.+)$/);
    if (listMatch) {
      flushParagraph();
      listItems.push(listMatch[1].trim());
      continue;
    }

    flushList();
    paragraphLines.push(line);
  }

  flushParagraph();
  flushList();

  return rawBlocks
    .map((block, index) => {
      if (block.kind === 'heading') {
        const tag = block.level === 2 ? 'h2' : 'h3';
        return `<${tag}>${formatInlineTokensHtml(block.text)}</${tag}>`;
      }
      if (block.kind === 'list') {
        const itemsHtml = block.items.map(item => `<li>${formatInlineTokensHtml(item)}</li>`).join('');
        return `<ul>${itemsHtml}</ul>`;
      }
      const hasNextBlock = index < rawBlocks.length - 1;
      if (hasNextBlock && isLikelyPlainTextHeading(block.text, block.lineCount)) {
        return `<h3>${formatInlineTokensHtml(block.text)}</h3>`;
      }
      return `<p>${formatInlineTokensHtml(block.text)}</p>`;
    })
    .join('\n');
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
          itemListElement: CORE_SERVICES.map(svc => ({
            '@type': 'Offer',
            itemOffered: { '@type': 'Service', name: svc.name }
          }))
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

function buildBlogPostingSchema(post, canonical, description, resolvedImage) {
  const authorName = String(post.author || SITE_NAME).trim() || SITE_NAME;
  const isBrandAuthor = authorName.toLowerCase().includes('growth marketing');

  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description,
    url: canonical,
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
    articleSection: post.category || 'Marketing',
    image: [resolvedImage],
    author: {
      '@type': isBrandAuthor ? 'Organization' : 'Person',
      name: authorName
    },
    publisher: {
      '@type': 'Organization',
      '@id': `${SITE_ORIGIN}/#organization`,
      name: SITE_NAME,
      logo: { '@type': 'ImageObject', url: DEFAULT_LOGO }
    },
    ...(post.publishedAt && /^\d{4}-\d{2}-\d{2}/.test(String(post.publishedAt).trim())
      ? { datePublished: String(post.publishedAt).trim() }
      : {})
  };
}

function buildPageSeoModel(routePath, posts) {
  const serviceNavLinks = CORE_SERVICES.map(
    svc => `<li><a href="/services#${escapeAttr(svc.id)}">${escapeHtml(svc.name)}</a>: ${escapeHtml(svc.summary)}</li>`
  ).join('');

  if (routePath === '/') {
    const featuredLinks = posts
      .slice(0, 3)
      .map(
        p =>
          `<article><h3><a href="/blog/${escapeAttr(p.slug)}">${escapeHtml(p.title)}</a></h3><p>${escapeHtml(p.excerpt)}</p><a href="/blog/${escapeAttr(p.slug)}">Read Article</a></article>`
      )
      .join('');

    return {
      title: 'Growth Marketing Agency | Digital Marketing, Meta Ads & Website Development',
      description:
        'Strategy-led digital marketing, Meta Ads, social media marketing, short-form reels, creative design, and company website development for growing businesses.',
      canonical: `${SITE_ORIGIN}/`,
      ogType: 'website',
      ogImage: DEFAULT_LOGO,
      extraSchema: '',
      mainInner: [
        `<section><h1>Marketing that Grows Your Business.</h1><p>Smart strategy, standout creativity, and marketing that helps your business get noticed and generate genuine enquiries.</p><p><a href="/#contact">Get Free Consultation</a> <a href="/services">Explore Services</a></p></section>`,
        `<section><h2>Partnering with ambitious brands to make marketing feel clear, creative, and effective.</h2><p>Growth Marketing Agency combines strategy, design, short-form video, and web development to build predictable customer interest.</p><p><a href="/about">More About Us</a></p></section>`,
        `<section><h2>What We Do</h2><ul>${serviceNavLinks}</ul><p><a href="/services">All Services</a></p></section>`,
        `<section><h2>How We Work</h2><ol><li>Understand</li><li>Plan</li><li>Create</li><li>Launch &amp; Improve</li></ol></section>`,
        featuredLinks
          ? `<section><h2>Ideas worth sharing.</h2>${featuredLinks}<p><a href="/blog">Explore All Posts</a></p></section>`
          : `<section><h2>Ideas worth sharing.</h2><p><a href="/blog">Explore the Blog</a></p></section>`
      ].join('')
    };
  }

  if (routePath === '/about') {
    const description =
      'Meet Growth Marketing Agency—a creative digital marketing partner helping businesses build clear brand strategy, content, and lasting customer connections.';
    return {
      title: 'About Us | Growth Marketing Agency',
      description,
      canonical: `${SITE_ORIGIN}/about`,
      ogType: 'website',
      ogImage: DEFAULT_LOGO,
      extraSchema: '',
      mainInner: [
        `<section><h1>People behind your brand's next chapter.</h1><p>We combine a fresh perspective, practical marketing expertise, and thoughtful creative work to help businesses grow with confidence.</p><p><a href="/#contact">Start a Conversation</a></p></section>`,
        `<section><h2>We believe good marketing should feel clear, creative, and human.</h2><h3>Your Dedicated Growth Partner.</h3><p>${escapeHtml(description)}</p><p><a href="/#contact">Explore partnership</a></p></section>`,
        `<section><h2>Simple process. Thoughtful execution.</h2><h3>Understand</h3><p>We listen to your goals, audience, business, and challenges.</p><h3>Plan</h3><p>We shape a focused strategy and a creative direction.</p><h3>Create</h3><p>We bring ideas to life across the right channels.</p><h3>Improve</h3><p>We learn from performance and keep refining the approach.</p></section>`,
        `<section><h2>Growth is a journey. We're in it with you.</h2><p>We value transparent communication, standout creativity, and work that supports real business goals.</p><p><a href="/services">Discover Our Services</a> <a href="/blog">Read Our Blog</a></p></section>`
      ].join('')
    };
  }

  if (routePath === '/services') {
    const description =
      'Explore our five core services: Social Media Marketing, Meta Ads, Video & Reels Production, Creative Design, and Company Website Development.';
    const serviceSections = CORE_SERVICES.map(
      svc =>
        `<section id="${escapeAttr(svc.id)}"><h2>${escapeHtml(svc.name)}</h2><h3>${escapeHtml(svc.tagline)}</h3><p>${escapeHtml(svc.summary)}</p><p><a href="/#contact">Let's discuss this</a></p></section>`
    ).join('');

    return {
      title: 'Digital Marketing & Website Services | Growth Marketing Agency',
      description,
      canonical: `${SITE_ORIGIN}/services`,
      ogType: 'website',
      ogImage: DEFAULT_LOGO,
      extraSchema: '',
      mainInner: [
        `<section><h1>Creative ideas. Practical marketing.</h1><p>From your first impression to your next campaign, explore what we can create together.</p></section>`,
        serviceSections,
        `<section><h2>The right service. The right strategy.</h2><p>We'll recommend a direction based on your goals rather than a fixed formula.</p><p><a href="/#contact">Request Service Proposal</a> <a href="/about">About Growth Marketing Agency</a> <a href="/blog">Marketing Insights</a></p></section>`
      ].join('')
    };
  }

  if (routePath === '/blog') {
    const description =
      'Practical insights on digital marketing, Meta Ads, social media planning, short-form video, creative design, and business websites.';
    const listHtml = posts
      .map(p => {
        const imgUrl = p.imageUrl ? resolveSocialImageUrl(p.imageUrl) : '';
        const imgTag = imgUrl
          ? `<img src="${escapeAttr(imgUrl)}" alt="${escapeAttr(p.imageAlt || p.title)}" loading="lazy" />`
          : '';
        const dateLabel = formatPublishedDateLabel(p.publishedAt);
        return `<article>${imgTag}<p><span>${escapeHtml(p.category || 'Marketing')}</span>${p.author ? ` · <span>${escapeHtml(p.author)}</span>` : ''}${dateLabel ? ` · <time>${escapeHtml(dateLabel)}</time>` : ''}</p><h3><a href="/blog/${escapeAttr(p.slug)}">${escapeHtml(p.title)}</a></h3><p>${escapeHtml(p.excerpt)}</p><p><a href="/blog/${escapeAttr(p.slug)}">Read Article</a></p></article>`;
      })
      .join('');

    return {
      title: 'Marketing Blog & Growth Insights | Growth Marketing Agency',
      description,
      canonical: `${SITE_ORIGIN}/blog`,
      ogType: 'website',
      ogImage: DEFAULT_LOGO,
      extraSchema: '',
      mainInner: `<section><h1>Ideas to make your brand grow.</h1><p>Clear, useful thoughts on marketing, creativity, social media, and everything in between.</p></section><section><h2>Explore the Blog.</h2>${listHtml || '<p>New articles coming soon.</p>'}</section>`
    };
  }

  if (routePath.startsWith('/blog/')) {
    const slug = routePath.slice('/blog/'.length);
    const post = posts.find(p => p.slug === slug);
    if (post) {
      const title = `${post.title} | Growth Marketing Agency`;
      const description = post.seoDescription || post.excerpt || post.title;
      const canonical = `${SITE_ORIGIN}/blog/${post.slug}`;
      const resolvedImage = resolveSocialImageUrl(post.imageUrl);
      const blogSchema = buildBlogPostingSchema(post, canonical, description, resolvedImage);
      const dateLabel = formatPublishedDateLabel(post.publishedAt);
      const coverHtml = post.imageUrl
        ? `<img src="${escapeAttr(resolvedImage)}" alt="${escapeAttr(post.imageAlt || post.title)}" />`
        : '';
      const relatedLinks = posts
        .filter(other => other.slug !== post.slug)
        .slice(0, 3)
        .map(
          other =>
            `<li><a href="/blog/${escapeAttr(other.slug)}">${escapeHtml(other.title)}</a></li>`
        )
        .join('');

      return {
        title,
        description,
        canonical,
        ogType: 'article',
        ogImage: resolvedImage,
        extraSchema: `\n  <script type="application/ld+json" data-schema="blog-posting">${JSON.stringify(blogSchema)}</script>`,
        mainInner: [
          `<article>`,
          `<nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/blog">Blog</a> / <span>${escapeHtml(post.category || 'Marketing')}</span></nav>`,
          `<header><p><span>${escapeHtml(post.category || 'Marketing')}</span>${post.author ? ` · By ${escapeHtml(post.author)}` : ''}${dateLabel ? ` · <time>${escapeHtml(dateLabel)}</time>` : ''}</p><h1>${escapeHtml(post.title)}</h1>${post.excerpt ? `<p>${escapeHtml(post.excerpt)}</p>` : ''}</header>`,
          coverHtml,
          `<div class="article-body">${renderArticleBlocksHtml(post.content, post.sections)}</div>`,
          relatedLinks ? `<section><h2>More from Growth Marketing Agency</h2><ul>${relatedLinks}</ul></section>` : '',
          `<footer><p><a href="/blog">All Blog Articles</a> · <a href="/services">Explore Services</a> · <a href="/#contact">Get Free Consultation</a></p></footer>`,
          `</article>`
        ].join('')
      };
    }
  }

  return buildPageSeoModel('/', posts);
}

/**
 * Pure-Node static HTML prerenderer generating complete SEO tags, JSON-LD schema,
 * internal links, headings, and full article copy without Chromium/OS dependencies.
 */
export function renderStaticHtmlFallback(rawShellHtml, routePath, posts) {
  const navLinks = `<header><nav aria-label="Main navigation"><a href="/">Home</a> <a href="/about">About Us</a> <a href="/services">Services</a> <a href="/blog">Blog</a> <a href="/#contact">Get Free Consultation</a></nav></header>`;
  const footerHtml = `<footer><p>© ${new Date().getUTCFullYear()} ${SITE_NAME}</p><nav aria-label="Footer"><a href="/">Home</a> <a href="/about">About Us</a> <a href="/services">Services</a> <a href="/blog">Blog</a></nav></footer>`;

  const seo = buildPageSeoModel(routePath, posts);
  const orgSchemaTag = `<script type="application/ld+json" data-schema="organization">${JSON.stringify(buildOrganizationSchema())}</script>${seo.extraSchema}`;

  return rawShellHtml
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(seo.title)}</title>`)
    .replace(/<meta[^>]+name="robots"[^>]*>/i, '<meta name="robots" content="index, follow">')
    .replace(/<meta[^>]+name="description"[^>]*>/i, `<meta name="description" content="${escapeAttr(seo.description)}">`)
    .replace(/<link[^>]+rel="canonical"[^>]*>/i, `<link rel="canonical" href="${escapeAttr(seo.canonical)}">`)
    .replace(/<meta[^>]+property="og:type"[^>]*>/i, `<meta property="og:type" content="${escapeAttr(seo.ogType)}">`)
    .replace(/<meta[^>]+property="og:url"[^>]*>/i, `<meta property="og:url" content="${escapeAttr(seo.canonical)}">`)
    .replace(/<meta[^>]+property="og:title"[^>]*>/i, `<meta property="og:title" content="${escapeAttr(seo.title)}">`)
    .replace(/<meta[^>]+property="og:description"[^>]*>/i, `<meta property="og:description" content="${escapeAttr(seo.description)}">`)
    .replace(/<meta[^>]+property="og:image"[^>]*>/i, `<meta property="og:image" content="${escapeAttr(seo.ogImage)}">`)
    .replace(/<meta[^>]+name="twitter:title"[^>]*>/i, `<meta name="twitter:title" content="${escapeAttr(seo.title)}">`)
    .replace(/<meta[^>]+name="twitter:description"[^>]*>/i, `<meta name="twitter:description" content="${escapeAttr(seo.description)}">`)
    .replace(/<meta[^>]+name="twitter:image"[^>]*>/i, `<meta name="twitter:image" content="${escapeAttr(seo.ogImage)}">`)
    .replace('</head>', `  ${orgSchemaTag}\n</head>`)
    .replace('<app-root></app-root>', `<app-root>${navLinks}<main id="main">${seo.mainInner}</main>${footerHtml}</app-root>`);
}

function stripTagsAndDecode(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Verifies that all required prerendered HTML files, sitemap.xml, and robots.txt
 * exist and contain complete SEO tags, headings, schemas, links, and article text.
 * Throws an Error to fail the build if anything is missing or incomplete.
 */
export function verifyPrerenderedDist(distDir = DIST_DIR, posts = readSnapshotPosts()) {
  const requiredRoutes = ['/', '/about', '/services', '/blog', ...posts.map(p => `/blog/${p.slug}`)];
  const expectedCanonicals = {
    '/': `${SITE_ORIGIN}/`,
    '/about': `${SITE_ORIGIN}/about`,
    '/services': `${SITE_ORIGIN}/services`,
    '/blog': `${SITE_ORIGIN}/blog`
  };

  for (const routePath of requiredRoutes) {
    const htmlFile = getPrerenderOutputPath(distDir, routePath);
    if (!fs.existsSync(htmlFile)) {
      throw new Error(`[seo:verify] Missing prerendered HTML for ${routePath} at ${htmlFile}`);
    }

    const html = fs.readFileSync(htmlFile, 'utf8');
    const title = html.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.trim();
    const canonical = html.match(/<link\s+rel="canonical"\s+href="([^"]*)"/i)?.[1];
    const desc = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i)?.[1]?.trim();
    const h1 = stripTagsAndDecode(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '');
    const plainText = stripTagsAndDecode(html);

    if (!title) {
      throw new Error(`[seo:verify] Missing <title> in ${routePath}`);
    }
    if (!desc) {
      throw new Error(`[seo:verify] Missing meta description in ${routePath}`);
    }
    const expectedCanonical = expectedCanonicals[routePath] || `${SITE_ORIGIN}${routePath}`;
    if (canonical !== expectedCanonical) {
      throw new Error(`[seo:verify] Canonical mismatch on ${routePath}: expected ${expectedCanonical}, got ${canonical}`);
    }
    if (!html.includes('application/ld+json') || !html.includes('Organization')) {
      throw new Error(`[seo:verify] Missing Organization JSON-LD schema on ${routePath}`);
    }
    if (!h1 || h1 === 'Loading article...' || h1 === 'Article not found') {
      throw new Error(`[seo:verify] Missing or placeholder <h1> on ${routePath}: "${h1}"`);
    }

    if (routePath.startsWith('/blog/')) {
      const slug = routePath.slice('/blog/'.length);
      const post = posts.find(p => p.slug === slug);
      if (!post) {
        throw new Error(`[seo:verify] Missing post record for ${routePath}`);
      }
      if (!html.includes('BlogPosting')) {
        throw new Error(`[seo:verify] Missing BlogPosting JSON-LD schema on ${routePath}`);
      }
      if (!html.includes(`href="/blog"`)) {
        throw new Error(`[seo:verify] Missing internal /blog link on ${routePath}`);
      }

      const contentWords = String(post.content || '')
        .split(/\r?\n/)
        .map(line => line.trim().replace(/^(?:[-*+•]|\d+[.)])\s+/, ''))
        .join(' ')
        .replace(/[#*`]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .split(' ')
        .filter(Boolean);
      const startSnippet = contentWords.slice(0, 6).join(' ');
      const endSnippet = contentWords.slice(-6).join(' ');
      if (startSnippet && !plainText.includes(startSnippet)) {
        throw new Error(`[seo:verify] Article opening body text missing on ${routePath} (expected "${startSnippet}")`);
      }
      if (endSnippet && !plainText.includes(endSnippet)) {
        throw new Error(`[seo:verify] Article closing body text missing or truncated on ${routePath} (expected "${endSnippet}")`);
      }

      if (post.imageUrl && !html.includes('<img')) {
        throw new Error(`[seo:verify] Article cover <img> missing on ${routePath}`);
      }
    }
  }

  const sitemapFile = path.join(distDir, 'sitemap.xml');
  if (!fs.existsSync(sitemapFile)) {
    throw new Error(`[seo:verify] Missing sitemap.xml at ${sitemapFile}`);
  }
  const sitemapXml = fs.readFileSync(sitemapFile, 'utf8');
  for (const routePath of requiredRoutes) {
    const locUrl = routePath === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${routePath}`;
    if (!sitemapXml.includes(`<loc>${locUrl}</loc>`)) {
      throw new Error(`[seo:verify] sitemap.xml is missing required URL: ${locUrl}`);
    }
  }

  const robotsFile = path.join(distDir, 'robots.txt');
  if (!fs.existsSync(robotsFile)) {
    throw new Error(`[seo:verify] Missing robots.txt at ${robotsFile}`);
  }
  const robotsTxt = fs.readFileSync(robotsFile, 'utf8');
  if (!robotsTxt.includes('Allow: /') || !robotsTxt.includes(`${SITE_ORIGIN}/sitemap.xml`)) {
    throw new Error('[seo:verify] robots.txt is missing Allow: / or Sitemap declaration');
  }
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
      const outFile = getPrerenderOutputPath(distDir, routePath);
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

export async function runPrerender(
  distDir = DIST_DIR,
  snapshotFile = SNAPSHOT_FILE,
  options = {}
) {
  const indexFile = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexFile)) {
    throw new Error(`Missing build output at ${indexFile}. Run "npm run build" first.`);
  }

  const rawShellHtml = fs.readFileSync(indexFile, 'utf8');
  const posts = readSnapshotPosts(snapshotFile);
  const routes = ['/about', '/services', '/blog', ...posts.map(p => `/blog/${p.slug}`), '/'];

  const usePlaywright =
    !process.env.VERCEL &&
    (options.usePlaywright === true ||
      process.argv.includes('--playwright') ||
      process.env.GMS_PRERENDER_ENGINE === 'playwright');

  let usedPlaywright = false;
  if (usePlaywright) {
    try {
      await prerenderWithPlaywright(rawShellHtml, routes, distDir);
      usedPlaywright = true;
    } catch (err) {
      console.warn(
        `[seo:prerender] Playwright Chromium unavailable (${err.message}). Using pure-Node static HTML prerenderer.`
      );
    }
  }

  if (!usedPlaywright) {
    for (const routePath of routes) {
      const html = renderStaticHtmlFallback(rawShellHtml, routePath, posts);
      const outFile = getPrerenderOutputPath(distDir, routePath);
      fs.mkdirSync(path.dirname(outFile), { recursive: true });
      fs.writeFileSync(outFile, html, 'utf8');
      console.log(`[seo:prerender] Generated (Static Node) ${path.relative(ROOT_DIR, outFile)}`);
    }
  }

  verifyPrerenderedDist(distDir, posts);
  console.log(`[seo:verify] Verified ${routes.length} routes, sitemap.xml, and robots.txt.`);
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
