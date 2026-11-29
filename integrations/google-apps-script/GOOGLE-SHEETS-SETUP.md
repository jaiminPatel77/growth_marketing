# Google Sheets & Apps Script Setup Guide (Beginner-Friendly)

This guide walks you step by step through connecting your existing **Growth Marketing Agency** Angular website to your two Google Sheets using **one Google Apps Script Web App**—with **no Firebase, no Vercel serverless functions, and no paid backend**.

> **Important:** Nothing is deployed to Google yet. Your Angular app will not save live enquiries or load live sheet blogs until **you** complete Steps 1–16 below using your own Google account.

---

## Your Two Google Sheets

1. **Enquiries Sheet (Private — keep restricted to you)**
   - Spreadsheet ID: `1KjU0L6FFW6Hp_frSbOYsAjTdsYJfV0KWponN1uaKkrk`
   - Exact tab name: `Enquiries`
   - URL: https://docs.google.com/spreadsheets/d/1KjU0L6FFW6Hp_frSbOYsAjTdsYJfV0KWponN1uaKkrk/edit
2. **Blogs Sheet**
   - Spreadsheet ID: `1YcCk8-NP88FAtNOaFKJZqWai5YKe7YkHxzBUwSJ89AA`
   - Exact tab name: `Blogs`
   - URL: https://docs.google.com/spreadsheets/d/1YcCk8-NP88FAtNOaFKJZqWai5YKe7YkHxzBUwSJ89AA/edit

> Make sure you are signed into Google with the account that **owns or has Edit access** to **both** spreadsheets before starting.

---

## Part 1: Create the Google Apps Script Backend

### Step 1 — Open your Enquiries spreadsheet
Open your Enquiries Google Sheet:
`https://docs.google.com/spreadsheets/d/1KjU0L6FFW6Hp_frSbOYsAjTdsYJfV0KWponN1uaKkrk/edit`

Check the bottom tab bar and verify the tab is named **`Enquiries`** (exact spelling and capitalization). Do **not** make this spreadsheet public; keep its Share setting as **Restricted**.

### Step 2 — Open Apps Script
In the top menu bar of the Google Sheet, click:
**Extensions** > **Apps Script**

A new browser tab opens with the Google Apps Script editor.

### Step 3 — Rename the project
At the top left, click **Untitled project**, rename it to:
`GMS Website Backend`
and click **Rename**.

### Step 4 — Paste `Code.gs`
1. In the left **Files** panel, click **`Code.gs`**.
2. Select everything currently inside `Code.gs` (usually an empty `myFunction()`) and delete it.
3. Open [`integrations/google-apps-script/Code.gs`](./Code.gs) from this repository, copy the entire file, and paste it into `Code.gs` in the Apps Script editor.

### Step 5 — Add `Bridge.html`
1. In the left **Files** panel, click the **`+`** icon next to **Files**.
2. Select **HTML**.
3. Type the exact name: **`Bridge`** and press **Enter** (Apps Script automatically creates `Bridge.html`).
4. Delete any starter HTML inside `Bridge.html`.
5. Open [`integrations/google-apps-script/Bridge.html`](./Bridge.html) from this repository, copy the entire file, and paste it into `Bridge.html`.

### Step 6 — Save the project
Press **`Ctrl + S`** (or click the **Save project** floppy-disk icon at the top) to save both `Code.gs` and `Bridge.html`.

### Step 7 — Review Spreadsheet IDs and Allowed Website Origins
In `Code.gs`, look at the `CONFIG` object at the top:
- `ENQUIRIES_SPREADSHEET_ID`: `'1KjU0L6FFW6Hp_frSbOYsAjTdsYJfV0KWponN1uaKkrk'`
- `ENQUIRIES_TAB_NAME`: `'Enquiries'`
- `BLOGS_SPREADSHEET_ID`: `'1YcCk8-NP88FAtNOaFKJZqWai5YKe7YkHxzBUwSJ89AA'`
- `BLOGS_TAB_NAME`: `'Blogs'`
- `DEFAULT_ALLOWED_ORIGINS`:
  - `'https://growthmarketingservice.com'`
  - `'https://www.growthmarketingservice.com'`
  - `'http://localhost:4200'`

*(Optional)* You can also override these without editing code via **Project Settings (gear icon) > Script Properties** using property keys `ENQUIRIES_SPREADSHEET_ID`, `BLOGS_SPREADSHEET_ID`, or `ALLOWED_ORIGINS` (comma-separated, e.g., `https://growthmarketingservice.com,http://localhost:4200`). Once you finish local testing and go live, you may remove `http://localhost:4200` if desired.

---

## Part 2: Initialize Headers & Grant Google Permissions

### Step 8 — Run the setup & verification functions
1. Open **`Code.gs`** in the editor.
2. In the top toolbar dropdown (next to **Debug**), select **`setupSheets`** and click **Run**.

### Step 9 — Grant Google permissions (first time only)
1. A popup says **Authorization required**. Click **Review permissions**.
2. Choose your Google account (the one that owns both spreadsheets).
3. If Google shows *"Google hasn't verified this app"*:
   - This is normal for your own private Apps Script project.
   - Click **Advanced** (bottom-left of the warning box).
   - Click **Go to GMS Website Backend (unsafe)**.
4. Review the requested Spreadsheet permissions and click **Allow**.
5. Wait for `setupSheets` to finish. Check both Google Sheets—Row 1 now has the exact column headers:
   - **Enquiries tab:** `EnquiryID | SubmittedAt | Name | Phone | Email | Business | Service | Message | SourcePage | Status`
   - **Blogs tab:** `ID | Slug | Title | Excerpt | Content | Category | ImageURL | ImageAlt | Author | PublishedAt | Status | Featured | SEODescription`
6. Next, select **`verifySetup`** in the toolbar dropdown and click **Run**. In the **Execution log**, verify you see `"ok": true` and `"enquiriesTabReady": true, "blogsTabReady": true`.

---

## Part 3: Deploy as a Web App

### Step 10 — Start a new deployment
At the top right of the Apps Script editor, click **Deploy** > **New deployment**.

### Step 11 — Choose Web app
Click the **gear icon** next to **Select type** and choose **Web app**.

### Step 12 — Set "Execute as"
Set **Execute as** to:
**Me (your-google-email@gmail.com)**

*(Why: This lets your script write to your private Enquiries sheet and read your Blogs sheet without exposing credentials or requiring website visitors to sign in.)*

### Step 13 — Set "Who has access"
Set **Who has access** to:
**Anyone**

*(Why: Public visitors browsing your marketing website are anonymous and are not signed into your Google Workspace. If you select "Only myself", visitors will be blocked with a Google sign-in wall.)*

### Step 14 — Authorize and Deploy
Click **Deploy**. If prompted to authorize again, complete the permission prompt.

### Step 15 — Copy your `/exec` Web App URL
Copy the **Web app URL** shown in the confirmation dialog. It looks like:
`https://script.google.com/macros/s/AKfycb.../exec`

> **Never share or commit private OAuth tokens or service-account keys.** The `/exec` URL is safe to place in your Angular environment config because all sensitive validation, spreadsheet IDs, origin checks, and write locks live inside Google Apps Script.

---

## Part 4: Connect the `/exec` URL to Your Angular Website

### Step 16 — Paste your `/exec` URL into Angular config
Open these two files in your Angular project and paste your copied `/exec` URL into `appsScriptDeploymentUrl`:

1. **Development (local testing on `http://localhost:4200`)**:
   `src/environments/environment.development.ts`
   ```ts
   appsScriptDeploymentUrl: 'https://script.google.com/macros/s/YOUR_REAL_DEPLOYMENT_ID/exec',
   ```
2. **Production (deployed site on `https://growthmarketingservice.com`)**:
   `src/environments/environment.ts`
   ```ts
   appsScriptDeploymentUrl: 'https://script.google.com/macros/s/YOUR_REAL_DEPLOYMENT_ID/exec',
   ```

> **Note:** Your Angular app caches published blog posts for **5 minutes** (`blogCacheTtlMs: 300000`) to avoid hitting Google Apps Script rate limits on every page navigation.

---

## Part 5: Test Live Blog Loading & Contact Enquiries

### Step 17 — Test blog loading locally
1. Run `npm start` in your project folder.
2. Open `http://localhost:4200/blog` in your browser.
3. Because your `Blogs` tab currently has no published rows yet, you should see the clean empty state: *"No published articles yet. Check back soon for fresh marketing insights."* (and NOT fake sample articles!).

### Step 18 — Submit a test enquiry
1. Open `http://localhost:4200/#contact`.
2. Enter your **Name** (required) and an Indian **Phone number** such as `+91 98765 43210` or `9876543210` (required). Optionally fill Email, Business, Service, and Message.
3. Click **Submit Enquiry**.
4. Confirm you see the inline green confirmation banner with a Reference ID (`GMS-YYYYMMDD-XXXXXX`) and that the form resets.

### Step 19 — Confirm the row in Google Sheets
Open your **`Enquiries`** tab in Google Sheets. Verify Row 2 contains:
- Unique `EnquiryID` (`GMS-...`)
- `SubmittedAt` in `Asia/Kolkata` (`IST`) timezone
- Your submitted `Name`, normalized `Phone` (`+91 XXXXX XXXXX`), `Email`, `Business`, `Service`, `Message`, `SourcePage`
- `Status` = `New`

### Step 20 — Add and publish a test blog
Open your **`Blogs`** tab and add two rows to test both `Published` and `Draft` behavior:

| ID | Slug | Title | Excerpt | Content | Category | ImageURL | ImageAlt | Author | PublishedAt | Status | Featured | SEODescription |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `1` | `welcome-to-growth` | `Welcome to Our Growth Journal` | `How practical marketing creates real enquiries.` | `## Start With Clarity\n\nGreat marketing begins with understanding your customer.\n\n- Clear offer\n- Consistent creative` | `Marketing` | *(blank or public HTTPS / Drive link)* | `Marketing strategy visual` | `Vrund` | `2026-11-29` | `Published` | `TRUE` | `How practical marketing creates real enquiries.` |
| `2` | `internal-draft-test` | `Secret Draft Article` | `Should stay hidden.` | `Draft text` | `Creative` | | | `Vrund` | `2026-11-29` | `Draft` | `FALSE` | `Draft` |

Wait for the 5-minute cache or clear `sessionStorage` (DevTools > Application > Session Storage > clear) and refresh `http://localhost:4200/blog`:
- **Published** article appears on `/blog`, on the Home page featured section, and at `/blog/welcome-to-growth`.
- **Draft** article does **NOT** appear anywhere and is never returned by Apps Script.

---

## Part 6: Uploading Blog Cover Images via Google Drive

> **Important CDN Limitation:** Google Drive is designed for file storage, **not** as a guaranteed high-traffic image CDN. Under heavy traffic or strict browser privacy settings, Drive image URLs can occasionally fail or throttle. Our Angular site automatically tries reliable Drive display formats and falls back to a branded card graphic if Drive cannot load the image. You can also paste any stable public `https://` image URL (e.g., from your website hosting `/assets/` or an image CDN) into `ImageURL`.

### Beginner Steps for Google Drive Cover Images
> **Need AI image prompts for ChatGPT or Gemini?** See [BLOG-IMAGE-PROMPT-GUIDE.md](../../BLOG-IMAGE-PROMPT-GUIDE.md) for copy-paste prompts tuned to our brand colors and safe framing.

1. **Create a Drive folder:** In Google Drive, click **+ New** > **New folder**, name it `GMS Blog Covers`.
2. **Upload an image:** Open the folder and upload a JPG, PNG, or WebP cover image (recommended ~1200×630 px, under 500 KB).
3. **Set image-level view permissions:** Right-click the uploaded image > **Share** > **Share**. Under **General access**, change *Restricted* to **Anyone with the link**, and make sure the role is **Viewer**. Click **Done**.
   - *(Never share private Drive files or folders containing confidential documents.)*
4. **Copy the link:** Click **Copy link** (it looks like `https://drive.google.com/file/d/1AbC.../view?usp=sharing`).
5. **Paste into `ImageURL`:** Paste that copied link directly into the **`ImageURL`** column of your published row in the `Blogs` sheet, and write a short description in **`ImageAlt`**.
6. **Test in an Incognito browser:** Open an **Incognito / Private** browser window (where you are NOT signed into Google), visit your `/blog` page, and confirm the image renders cleanly. If it shows the branded gradient card instead, double-check step 3 (*Anyone with the link -> Viewer*).

---

## Part 7: Updating, Monitoring & Rolling Back

### Step 21 — Update Apps Script after future code edits
Whenever you edit `Code.gs` or `Bridge.html`:
1. Save your changes (`Ctrl + S`).
2. Click **Deploy** > **Manage deployments**.
3. Click the **pencil (Edit)** icon next to your active Web app deployment.
4. Under **Version**, choose **New version** (critical—editing without selecting *New version* runs old code!).
5. Click **Deploy**. Your `/exec` URL stays the same!

### Step 22 — Check errors under Executions
In the left sidebar of the Apps Script editor, click **Executions** (list icon) to inspect recent runs, timestamps, and any error logs from `submitWebsiteEnquiry` or `getPublishedBlogs`.

### Step 23 — Roll back or disable the integration
- **To roll back:** Go to **Deploy** > **Manage deployments** > **Edit** > choose a previous working **Version** > **Deploy**.
- **To disable immediately:** Click **Archive** on the deployment in **Manage deployments**, or clear `appsScriptDeploymentUrl: ''` in your Angular `environment.ts` and redeploy the frontend.

---

## Known Security, CORS & Quota Notes

- **Why an iframe bridge instead of `fetch()`:** Google Apps Script `ContentService` does not respond to cross-origin `OPTIONS` preflight requests for JSON `POST` calls from a separate domain (`https://growthmarketingservice.com`). Using `HtmlService` (`Bridge.html`) + `google.script.run` + `postMessage` with strict origin, source, token, and request-ID verification avoids CORS failures without using unreliable `mode: 'no-cors'`.
- **Origin checks are not authentication:** A public website form can always be called by automated scripts. To protect your sheet, `Code.gs` enforces server-side input validation, field length limits, spreadsheet formula-injection escaping (`=`, `+`, `-`, `@`), `LockService` write locking, honeypot filtering, duplicate `requestId` deduplication, and `CacheService` per-phone/global throttling. (Google Apps Script does not expose a trustworthy client IP address.)
- **Google Apps Script Quotas:** Free Gmail accounts allow ~20,000 `UrlFetch`/runtime triggers per day and up to ~30 simultaneous script executions. For a typical agency website, this is plenty; the 5-minute blog cache keeps Apps Script executions low.

