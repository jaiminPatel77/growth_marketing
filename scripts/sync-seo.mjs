import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const SITE_ORIGIN = 'https://growthmarketingservice.com';

const ROOT_DIR = process.cwd();
const ENV_FILE = path.join(ROOT_DIR, 'src', 'environments', 'environment.ts');
const SNAPSHOT_FILE = path.join(ROOT_DIR, 'src', 'app', 'core', 'data', 'published-blogs.snapshot.ts');
const SITEMAP_FILE = path.join(ROOT_DIR, 'public', 'sitemap.xml');

export function readDeploymentUrl(envFile = ENV_FILE) {
  if (process.env.GMS_APPS_SCRIPT_URL) {
    return process.env.GMS_APPS_SCRIPT_URL.trim();
  }
  if (!fs.existsSync(envFile)) {
    return '';
  }
  const content = fs.readFileSync(envFile, 'utf8');
  const match = content.match(/appsScriptDeploymentUrl:\s*['"]([^'"]*)['"]/);
  return match?.[1]?.trim() || '';
}

export function readExistingSnapshot(snapshotFile = SNAPSHOT_FILE) {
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
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function sanitizeSlug(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizePublishedRecords(records) {
  const seenSlugs = new Set();
  const valid = [];

  for (const row of records) {
    if (!row || typeof row !== 'object') {
      continue;
    }
    const status = String(row.status ?? row.Status ?? '').trim().toLowerCase();
    if (status !== 'published') {
      continue;
    }
    const title = String(row.title ?? row.Title ?? '').trim();
    if (!title) {
      continue;
    }
    const slug = sanitizeSlug(row.slug ?? row.Slug ?? row.id ?? row.ID ?? title);
    if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || seenSlugs.has(slug)) {
      continue;
    }
    seenSlugs.add(slug);

    const rawDate = String(row.publishedAt ?? row.PublishedAt ?? '').trim();
    const normalizedDate = /^\d{4}-\d{2}-\d{2}/.test(rawDate) ? rawDate.slice(0, 10) : '';

    valid.push({
      id: String(row.id ?? row.ID ?? slug).trim() || slug,
      slug,
      title,
      excerpt: String(row.excerpt ?? row.Excerpt ?? '').trim(),
      content: String(row.content ?? row.Content ?? '').trim(),
      category: String(row.category ?? row.Category ?? 'Marketing').trim() || 'Marketing',
      imageUrl: String(row.imageUrl ?? row.ImageURL ?? '').trim(),
      imageAlt: String(row.imageAlt ?? row.ImageAlt ?? title).trim() || title,
      author: String(row.author ?? row.Author ?? 'Growth Marketing Team').trim() || 'Growth Marketing Team',
      publishedAt: normalizedDate,
      status: 'Published',
      featured: Boolean(
        row.featured === true ||
          row.Featured === true ||
          String(row.featured ?? row.Featured ?? '').trim().toLowerCase() === 'true'
      ),
      seoDescription: String(row.seoDescription ?? row.SEODescription ?? row.excerpt ?? row.Excerpt ?? title).trim()
    });
  }

  return valid;
}

export function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Builds sitemap.xml with strictly canonical HTTPS URLs.
 * Only sets <lastmod> when meaningful ISO dates exist (publishedAt for articles,
 * latest article publishedAt for /blog) so values do not falsely change on every build.
 */
export function buildSitemapXml(publishedPosts) {
  const validDates = publishedPosts
    .map(p => p.publishedAt)
    .filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  const latestBlogDate = validDates.length > 0 ? validDates[validDates.length - 1] : null;

  const urls = [
    { loc: `${SITE_ORIGIN}/`, lastmod: null, changefreq: 'weekly', priority: '1.0' },
    { loc: `${SITE_ORIGIN}/about`, lastmod: null, changefreq: 'monthly', priority: '0.8' },
    { loc: `${SITE_ORIGIN}/services`, lastmod: null, changefreq: 'weekly', priority: '0.9' },
    { loc: `${SITE_ORIGIN}/blog`, lastmod: latestBlogDate, changefreq: 'daily', priority: '0.9' }
  ];

  for (const post of publishedPosts) {
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(post.publishedAt) ? post.publishedAt : null;
    urls.push({
      loc: `${SITE_ORIGIN}/blog/${encodeURIComponent(post.slug)}`,
      lastmod: validDate,
      changefreq: 'weekly',
      priority: '0.8'
    });
  }

  const entries = urls
    .map(u => {
      const lastmodTag = u.lastmod ? `\n    <lastmod>${escapeXml(u.lastmod)}</lastmod>` : '';
      return `  <url>
    <loc>${escapeXml(u.loc)}</loc>${lastmodTag}
    <changefreq>${escapeXml(u.changefreq)}</changefreq>
    <priority>${escapeXml(u.priority)}</priority>
  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;
}

export function writeSnapshotTs(publishedPosts, snapshotFile = SNAPSHOT_FILE) {
  const tsContent = `import { RawSheetBlogRecord } from '../models/blog.model';

/**
 * Build-time snapshot of Published articles synced from the Blogs Google Sheet
 * via \`npm run seo:sync\`. Used for static prerendering and instant crawlable HTML
 * before live Google Sheets refresh runs in the browser.
 *
 * Never contains Draft articles or Enquiries data.
 */
export const PUBLISHED_BLOGS_SNAPSHOT: RawSheetBlogRecord[] = ${JSON.stringify(publishedPosts, null, 2)};
`;
  fs.writeFileSync(snapshotFile, tsContent, 'utf8');
}

export async function fetchLivePublishedBlogs(deploymentUrl) {
  const feedUrl = new URL(deploymentUrl);
  feedUrl.searchParams.set('mode', 'seo-feed');

  const response = await fetch(feedUrl.toString(), {
    method: 'GET',
    redirect: 'follow',
    signal: AbortSignal.timeout(12000)
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} from Apps Script seo-feed`);
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('json')) {
    throw new Error(
      'Apps Script did not return JSON for ?mode=seo-feed (update Web App deployment version to enable live sync)'
    );
  }

  const data = await response.json();
  if (!data || data.ok !== true || !Array.isArray(data.posts)) {
    throw new Error(data?.error || 'Invalid seo-feed JSON payload');
  }

  return data.posts;
}

export async function runSync() {
  const deploymentUrl = readDeploymentUrl();
  let records = readExistingSnapshot();
  let syncSource = 'existing-snapshot';

  if (deploymentUrl) {
    try {
      records = await fetchLivePublishedBlogs(deploymentUrl);
      syncSource = 'live-google-sheets';
    } catch (err) {
      console.warn(`[seo:sync] Live fetch skipped/failed (${err.message}). Using existing snapshot.`);
    }
  } else {
    console.log('[seo:sync] No appsScriptDeploymentUrl configured; keeping existing snapshot.');
  }

  const publishedPosts = normalizePublishedRecords(records);
  writeSnapshotTs(publishedPosts);

  const sitemapXml = buildSitemapXml(publishedPosts);
  fs.writeFileSync(SITEMAP_FILE, sitemapXml, 'utf8');

  console.log(
    `[seo:sync] Complete (${syncSource}). Published articles: ${publishedPosts.length}. Wrote public/sitemap.xml.`
  );
}

const isMainModule =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  runSync().catch(err => {
    console.error('[seo:sync] Fatal error:', err);
    process.exit(1);
  });
}
