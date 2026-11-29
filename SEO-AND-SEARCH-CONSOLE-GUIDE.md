# Technical SEO, Sitemap & Google Search Console Guide

Website Domain: `https://growthmarketingservice.com`

---

## 1. How Technical SEO Works in This Architecture

- **Crawlable Routes & Ordinary HTML Links:**
  - Main routes: `/`, `/about`, `/services`, `/blog`
  - Individual published blog articles: `/blog/<slug>`
  - Every blog card on `/` and `/blog` uses standard `<a href="/blog/<slug>">` links (`routerLink`), so Googlebot discovers every published article natively without clicking JavaScript buttons.
- **Unique Meta, Canonicals & Structured Data (`SeoService`):**
  - Every route sets a unique `<title>`, `<meta name="description">`, `<meta name="robots">`, Open Graph / Twitter metadata, and a self-referencing `<link rel="canonical" href="https://growthmarketingservice.com...">`.
  - Global `Organization` + `WebSite` JSON-LD (using strictly verified business details & the 5 services—no fabricated addresses, phone numbers, or ratings).
  - Per-article `BlogPosting` JSON-LD on `/blog/<slug>`.
  - Invalid/unpublished `/blog/<slug>` routes automatically output `noindex, nofollow`.
- **Googlebot-Safe Welcome Video Intro:**
  - `WelcomeIntroComponent` automatically bypasses the full-screen video overlay during static prerendering (`__GMS_PRERENDER__`) and for search/preview bots (`Googlebot`, `Google-InspectionTool`, `Lighthouse`, etc.), while playing normally for human visitors.
- **Static Prerendering (SSG) + Live Google Sheets Refresh:**
  - Because Googlebot may not wait for cross-origin `script.google.com` iframe RPCs on initial crawl, `npm run build:seo` syncs all **`Published`** posts from Google Sheets (`?mode=seo-feed`), generates `public/sitemap.xml`, builds Angular, and prerenders `/`, `/about`, `/services`, `/blog`, and every `/blog/<slug>` into static HTML files in `dist/growth-marketing-angular/browser/`.
  - Real human visitors still fetch fresh updates live from Google Sheets via `AppsScriptBridgeService`.

---

## 2. Keeping `sitemap.xml` & Prerendered Articles Updated When You Publish a New Blog

### First-Time Step (One-Time Apps Script Redeploy)
We added `?mode=seo-feed` to [Code.gs](file:///C:/Users/TusharQA/OneDrive/Desktop/Personal-Projects/Vrund/growth_marketing/integrations/google-apps-script/Code.gs) so the build script can fetch **`Published`** articles (never `Draft`s, never `Enquiries`) as JSON:
1. Copy the updated `Code.gs` into your `GMS Website Backend` Apps Script project and press **Ctrl + S**.
2. Click **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy**. *(Your `/exec` URL stays identical.)*

### Option A — Manual Rebuild When Publishing (Simplest)
Whenever you add or publish a new blog row in your `Blogs` Google Sheet, run:
```bash
npm run build:seo
```
Then deploy `dist/growth-marketing-angular/browser/` to your hosting provider. This automatically:
1. Pulls all `Published` articles from Google Sheets (`scripts/sync-seo.mjs`).
2. Regenerates `public/sitemap.xml` (excluding `Draft` and invalid rows).
3. Rebuilds Angular and prerenders every route + `/blog/<slug>` HTML page (`scripts/prerender.mjs`).

### Option B — Automatic Scheduled / Webhook Rebuild (Recommended for Hands-Off Publishing)
If your site is hosted on **Vercel**, **Netlify**, **Cloudflare Pages**, or **GitHub Actions**:
1. Create a **Deploy Hook URL** in your hosting dashboard (e.g., Vercel → Project Settings → Git → Deploy Hooks) or a GitHub `repository_dispatch` workflow that runs `npm run build:seo` and deploys `dist/growth-marketing-angular/browser/`.
2. Set your Vercel/Netlify build command to:
   ```bash
   npm run build:seo
   ```
   *(If Playwright browser binary isn't cached on CI, run `npx playwright install chromium` before `npm run build:seo`, or run `npm run seo:sync && npm run build` if using pure SPA + dynamic sitemap.)*
3. Trigger a daily scheduled rebuild (or an Apps Script time-driven trigger calling `UrlFetchApp.fetch(DEPLOY_HOOK_URL, { method: 'post' })`) so newly published Google Sheet articles automatically appear in `sitemap.xml` and static HTML without touching code.

---

## 3. Google Search Console — Step-by-Step Guide

> **Note:** Search Console submission and indexing must be completed manually by the domain owner inside Google Search Console; local builds cannot claim Google has indexed URLs yet.

### Step 1 — Verify Domain Ownership
1. Open [Google Search Console](https://search.google.com/search-console).
2. Click **Add property**.
3. Choose **Domain** (`growthmarketingservice.com`) — recommended because it covers both `https://` and `www.` — or **URL prefix** (`https://growthmarketingservice.com/`).
4. Follow Google's DNS `TXT` record verification instruction in your domain registrar (e.g., GoDaddy, Cloudflare, Namecheap), wait a few minutes, and click **Verify**.

### Step 2 — Verify `robots.txt` and `sitemap.xml` Are Live
After deploying `dist/growth-marketing-angular/browser/` to `https://growthmarketingservice.com`:
1. Open `https://growthmarketingservice.com/robots.txt` in your browser — confirm it shows `Allow: /` and `Sitemap: https://growthmarketingservice.com/sitemap.xml`.
2. Open `https://growthmarketingservice.com/sitemap.xml` — confirm valid XML listing `/`, `/about`, `/services`, `/blog`, and your published `/blog/<slug>` URLs (and zero `Draft` URLs).

### Step 3 — Submit Your Sitemap
1. In Google Search Console's left menu, click **Sitemaps**.
2. Under **Add a new sitemap**, type:
   `sitemap.xml`
3. Click **Submit**.
4. Confirm the status shows **Success** (or refreshes shortly after Google fetches it) and displays the discovered URL count.

### Step 4 — Inspect & Request Indexing for Key Pages
1. In the top search bar of Google Search Console (**Inspect any URL in "growthmarketingservice.com"**), test each URL one by one:
   - `https://growthmarketingservice.com/`
   - `https://growthmarketingservice.com/about`
   - `https://growthmarketingservice.com/services`
   - `https://growthmarketingservice.com/blog`
   - Each published blog article URL (`https://growthmarketingservice.com/blog/<your-slug>`)
2. Click **Test Live URL** to verify:
   - Page is available and crawlable (not blocked by `robots.txt` or `noindex`).
   - Click **View Tested Page → HTML / Screenshot** to confirm Googlebot sees your full page heading, article body, canonical URL, and structured data (without being blocked by the welcome video).
3. Click **Request Indexing** for each inspected URL.

### Step 5 — Monitor Over Time
- Check **Indexing → Pages** weekly to verify all submitted URLs transition from *Discovered* to *Indexed* and watch for any Soft 404 or Redirect notices.
- Check **Enhancements / Rich Results** (or [Google Rich Results Test](https://search.google.com/test/rich-results)) on a published blog URL to validate your `Organization` and `BlogPosting` JSON-LD schemas.

