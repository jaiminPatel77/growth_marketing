import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildSitemapXml,
  escapeXml,
  normalizePublishedRecords
} from './sync-seo.mjs';
import {
  renderStaticHtmlFallback,
  runPrerender,
  verifyPrerenderedDist
} from './prerender.mjs';

test('normalizePublishedRecords excludes Draft, empty titles, and duplicate slugs', () => {
  const normalized = normalizePublishedRecords([
    { ID: '1', Slug: 'first-post', Title: 'First Post', Status: 'Published', PublishedAt: '2026-11-29' },
    { ID: '2', Slug: 'first-post', Title: 'Duplicate Slug', Status: 'Published' },
    { ID: '3', Slug: 'draft-post', Title: 'Draft Post', Status: 'Draft' },
    { ID: '4', Slug: 'no-title', Title: '', Status: 'Published' }
  ]);

  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].slug, 'first-post');
  assert.equal(normalized[0].publishedAt, '2026-11-29');
});

test('buildSitemapXml outputs valid HTTPS growthmarketingservice.com URLs without volatile static lastmod', () => {
  const posts = normalizePublishedRecords([
    {
      ID: '10',
      Slug: 'seo-guide',
      Title: 'SEO Guide',
      Status: 'Published',
      PublishedAt: '2026-11-28'
    }
  ]);

  const xml = buildSitemapXml(posts);

  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  assert.ok(xml.includes('<loc>https://growthmarketingservice.com/</loc>'));
  assert.ok(xml.includes('<loc>https://growthmarketingservice.com/about</loc>'));
  assert.ok(xml.includes('<loc>https://growthmarketingservice.com/services</loc>'));
  assert.ok(xml.includes('<loc>https://growthmarketingservice.com/blog</loc>'));
  assert.ok(xml.includes('<loc>https://growthmarketingservice.com/blog/seo-guide</loc>'));
  assert.ok(xml.includes('<lastmod>2026-11-28</lastmod>'));
  assert.ok(!xml.includes('localhost'));
  assert.ok(!xml.includes('vercel.app'));
  // Ensure static routes do not inject today's date when deterministic
  assert.equal((xml.match(/<lastmod>/g) || []).length, 2); // /blog + /blog/seo-guide
});

test('escapeXml encodes special XML characters', () => {
  assert.equal(escapeXml('A & B <test> "q"'), 'A &amp; B &lt;test&gt; &quot;q&quot;');
});

test('renderStaticHtmlFallback injects canonical, schema, Drive image, multiline meta tags, H1, lists, and full article text', () => {
  const shell = `<!doctype html><html><head><title>Old</title><meta name="robots" content="index, follow"><meta name="description"\n    content="Old"><link rel="canonical" href="https://growthmarketingservice.com/"><meta property="og:type" content="website"><meta property="og:url" content="https://growthmarketingservice.com/"><meta property="og:title" content="Old"><meta property="og:description"\n    content="Old"><meta property="og:image" content="https://growthmarketingservice.com/assets/images/growth-logo.png"><meta name="twitter:title" content="Old"><meta name="twitter:description"\n    content="Old"><meta name="twitter:image" content="https://growthmarketingservice.com/assets/images/growth-logo.png"></head><body><app-root></app-root></body></html>`;
  const posts = [
    {
      slug: 'website-2026',
      title: 'Website Strategy 2026',
      excerpt: 'Build customer trust online.',
      content: 'Plain Lead Heading\n\n## Why It Matters\n\n- Fast mobile load\n- Clear enquiry paths\n\nFull article content visible to crawlers.',
      category: 'Website Development',
      imageUrl: 'https://drive.google.com/file/d/1AAVc0grS0DiXpwNbrWKZmZOxeVukuwDi/view?usp=drive_link',
      imageAlt: 'Laptop and mobile showcase of business website',
      author: 'Growth Marketing Agency',
      publishedAt: '2026-11-29',
      status: 'Published',
      seoDescription: 'Website strategy guide.'
    }
  ];

  const html = renderStaticHtmlFallback(shell, '/blog/website-2026', posts);
  assert.ok(html.includes('<title>Website Strategy 2026 | Growth Marketing Agency</title>'));
  assert.ok(html.includes('<meta name="description" content="Website strategy guide.">'));
  assert.ok(html.includes('<meta name="twitter:description" content="Website strategy guide.">'));
  assert.ok(html.includes('<link rel="canonical" href="https://growthmarketingservice.com/blog/website-2026">'));
  assert.ok(html.includes('https://drive.google.com/thumbnail?id=1AAVc0grS0DiXpwNbrWKZmZOxeVukuwDi&amp;sz=w1200') || html.includes('https://drive.google.com/thumbnail?id=1AAVc0grS0DiXpwNbrWKZmZOxeVukuwDi&sz=w1200'));
  assert.ok(html.includes('alt="Laptop and mobile showcase of business website"'));
  assert.ok(html.includes('<h1>Website Strategy 2026</h1>'));
  assert.ok(html.includes('<h3>Plain Lead Heading</h3>'));
  assert.ok(html.includes('<h2>Why It Matters</h2>'));
  assert.ok(html.includes('<ul><li>Fast mobile load</li><li>Clear enquiry paths</li></ul>'));
  assert.ok(html.includes('Full article content visible to crawlers.'));
  assert.ok(html.includes('BlogPosting'));
});

test('renderStaticHtmlFallback injects unique SEO tags and main H1 for /, /about, /services, /blog', () => {
  const shell = `<!doctype html><html><head><title>Old</title><meta name="robots" content="index, follow"><meta name="description" content="Old"><link rel="canonical" href="https://growthmarketingservice.com/"><meta property="og:type" content="website"><meta property="og:url" content="https://growthmarketingservice.com/"><meta property="og:title" content="Old"><meta property="og:description" content="Old"><meta property="og:image" content="https://growthmarketingservice.com/assets/images/growth-logo.png"><meta name="twitter:title" content="Old"><meta name="twitter:description" content="Old"><meta name="twitter:image" content="https://growthmarketingservice.com/assets/images/growth-logo.png"></head><body><app-root></app-root></body></html>`;
  const posts = [
    {
      slug: 'website-2026',
      title: 'Website Strategy 2026',
      excerpt: 'Build customer trust online.',
      content: 'Body copy.',
      status: 'Published'
    }
  ];

  const cases = [
    {
      route: '/',
      canonical: 'https://growthmarketingservice.com/',
      h1: 'Marketing that Grows Your Business.'
    },
    {
      route: '/about',
      canonical: 'https://growthmarketingservice.com/about',
      h1: "People behind your brand's next chapter."
    },
    {
      route: '/services',
      canonical: 'https://growthmarketingservice.com/services',
      h1: 'Creative ideas. Practical marketing.'
    },
    {
      route: '/blog',
      canonical: 'https://growthmarketingservice.com/blog',
      h1: 'Ideas to make your brand grow.'
    }
  ];

  for (const item of cases) {
    const html = renderStaticHtmlFallback(shell, item.route, posts);
    assert.ok(html.includes(`<link rel="canonical" href="${item.canonical}">`));
    assert.ok(html.includes(`<h1>${item.h1}</h1>`));
    assert.ok(html.includes('application/ld+json'));
    assert.ok(html.includes('href="/services"'));
  }
});

test('runPrerender and verifyPrerenderedDist enforce complete static HTML and fail on missing or incomplete article HTML', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gms-prerender-test-'));
  const distDir = path.join(tmpDir, 'browser');
  fs.mkdirSync(distDir, { recursive: true });

  const shell = `<!doctype html><html><head><title>Old</title><meta name="robots" content="index, follow"><meta name="description"\n    content="Old"><link rel="canonical" href="https://growthmarketingservice.com/"><meta property="og:type" content="website"><meta property="og:url" content="https://growthmarketingservice.com/"><meta property="og:title" content="Old"><meta property="og:description" content="Old"><meta property="og:image" content="https://growthmarketingservice.com/assets/images/growth-logo.png"><meta name="twitter:title" content="Old"><meta name="twitter:description" content="Old"><meta name="twitter:image" content="https://growthmarketingservice.com/assets/images/growth-logo.png"></head><body><app-root></app-root></body></html>`;
  fs.writeFileSync(path.join(distDir, 'index.html'), shell, 'utf8');
  fs.writeFileSync(
    path.join(distDir, 'robots.txt'),
    'User-agent: *\nAllow: /\n\nSitemap: https://growthmarketingservice.com/sitemap.xml\n',
    'utf8'
  );

  const posts = normalizePublishedRecords([
    {
      ID: '2',
      Slug: 'verified-growth-post',
      Title: 'Verified Growth Post',
      Excerpt: 'Helpful summary for crawlers.',
      Content: 'First section heading\n\nComplete opening body text and closing conclusion paragraph for search indexing.',
      Category: 'Marketing',
      ImageURL: 'https://growthmarketingservice.com/assets/images/growth-logo.png',
      ImageAlt: 'Growth preview banner',
      Author: 'Growth Marketing Agency',
      PublishedAt: '2026-11-29',
      Status: 'Published',
      SeoDescription: 'Verified article description.'
    }
  ]);

  const snapshotFile = path.join(tmpDir, 'snapshot.ts');
  fs.writeFileSync(
    snapshotFile,
    `export const PUBLISHED_BLOGS_SNAPSHOT: RawSheetBlogRecord[] = ${JSON.stringify(posts, null, 2)};\n`,
    'utf8'
  );
  fs.writeFileSync(path.join(distDir, 'sitemap.xml'), buildSitemapXml(posts), 'utf8');

  try {
    await runPrerender(distDir, snapshotFile);
    const articleFile = path.join(distDir, 'blog', 'verified-growth-post', 'index.html');
    const originalArticleHtml = fs.readFileSync(articleFile, 'utf8');

    // Placeholder H1 must fail verification
    fs.writeFileSync(
      articleFile,
      originalArticleHtml.replace('<h1>Verified Growth Post</h1>', '<h1>Loading article...</h1>'),
      'utf8'
    );
    assert.throws(() => verifyPrerenderedDist(distDir, posts), /Loading article/);

    // Missing article body text must fail verification
    fs.writeFileSync(
      articleFile,
      originalArticleHtml.replace('Complete opening body text and closing conclusion paragraph for search indexing.', 'Truncated.'),
      'utf8'
    );
    assert.throws(() => verifyPrerenderedDist(distDir, posts), /body text missing/);

    // Missing BlogPosting schema must fail verification
    fs.writeFileSync(
      articleFile,
      originalArticleHtml.replace(/BlogPosting/g, 'Thing'),
      'utf8'
    );
    assert.throws(() => verifyPrerenderedDist(distDir, posts), /BlogPosting/);

    // Deleted article HTML must fail verification
    fs.rmSync(articleFile);
    assert.throws(() => verifyPrerenderedDist(distDir, posts), /Missing prerendered HTML/);

    // Missing blog URL in sitemap.xml must fail verification
    fs.writeFileSync(articleFile, originalArticleHtml, 'utf8');
    fs.writeFileSync(path.join(distDir, 'sitemap.xml'), buildSitemapXml([]), 'utf8');
    assert.throws(() => verifyPrerenderedDist(distDir, posts), /sitemap\.xml is missing/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('src/index.html pre-Angular boot cover preserves prerendered SEO HTML and non-JS/crawler accessibility', () => {
  const indexHtmlPath = path.join(process.cwd(), 'src', 'index.html');
  const rawIndex = fs.readFileSync(indexHtmlPath, 'utf8');
  assert.ok(rawIndex.includes('id="gms-boot-cover"'));
  assert.ok(rawIndex.includes('<noscript><style>#gms-boot-cover{display:none!important;}</style></noscript>'));
  assert.ok(rawIndex.includes('prefers-reduced-motion: reduce'));
  assert.ok(rawIndex.includes('googlebot'));

  const posts = [
    {
      slug: 'website-2026',
      title: 'Website Strategy 2026',
      excerpt: 'Build trust online.',
      content: 'Full crawlable article text preserved inside app-root.',
      status: 'Published'
    }
  ];

  const prerendered = renderStaticHtmlFallback(rawIndex, '/blog/website-2026', posts);
  assert.ok(prerendered.includes('id="gms-boot-cover"'));
  assert.ok(prerendered.includes('<app-root><header>'));
  assert.ok(prerendered.includes('<h1>Website Strategy 2026</h1>'));
  assert.ok(prerendered.includes('Full crawlable article text preserved inside app-root.'));
});

