import { RawSheetBlogRecord } from '../models/blog.model';

/**
 * Build-time snapshot of Published articles synced from the Blogs Google Sheet
 * via `npm run seo:sync`. Used for static prerendering and instant crawlable HTML
 * before live Google Sheets refresh runs in the browser.
 *
 * Never contains Draft articles or Enquiries data.
 */
export const PUBLISHED_BLOGS_SNAPSHOT: RawSheetBlogRecord[] = [];
