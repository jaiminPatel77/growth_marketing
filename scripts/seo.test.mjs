import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSitemapXml,
  escapeXml,
  normalizePublishedRecords
} from './sync-seo.mjs';
import { renderStaticHtmlFallback } from './prerender.mjs';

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

test('renderStaticHtmlFallback injects canonical, schema, H1, and full article text', () => {
  const shell = `<!doctype html><html><head><title>Old</title><meta name="description" content="Old"><link rel="canonical" href="https://growthmarketingservice.com/"><meta property="og:type" content="website"><meta property="og:url" content="https://growthmarketingservice.com/"><meta property="og:title" content="Old"><meta property="og:description" content="Old"><meta name="twitter:title" content="Old"><meta name="twitter:description" content="Old"></head><body><app-root></app-root></body></html>`;
  const posts = [
    {
      slug: 'website-2026',
      title: 'Website Strategy 2026',
      excerpt: 'Build customer trust online.',
      content: '## Why It Matters\n\nFull article content visible to crawlers.',
      category: 'Website Development',
      author: 'GMS',
      publishedAt: '2026-11-29',
      status: 'Published',
      seoDescription: 'Website strategy guide.'
    }
  ];

  const html = renderStaticHtmlFallback(shell, '/blog/website-2026', posts);
  assert.ok(html.includes('<title>Website Strategy 2026 | Growth Marketing Agency</title>'));
  assert.ok(html.includes('<link rel="canonical" href="https://growthmarketingservice.com/blog/website-2026">'));
  assert.ok(html.includes('<h1>Website Strategy 2026</h1>'));
  assert.ok(html.includes('Full article content visible to crawlers.'));
  assert.ok(html.includes('BlogPosting'));
});

test('renderStaticHtmlFallback injects unique SEO tags and main H1 for /, /about, /services, /blog', () => {
  const shell = `<!doctype html><html><head><title>Old</title><meta name="description" content="Old"><link rel="canonical" href="https://growthmarketingservice.com/"><meta property="og:type" content="website"><meta property="og:url" content="https://growthmarketingservice.com/"><meta property="og:title" content="Old"><meta property="og:description" content="Old"><meta name="twitter:title" content="Old"><meta name="twitter:description" content="Old"></head><body><app-root></app-root></body></html>`;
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
    assert.ok(html.includes('href="/blog/website-2026"') || item.route === '/about' || item.route === '/services');
  }
});

