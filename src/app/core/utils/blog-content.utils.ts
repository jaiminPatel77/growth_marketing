import {
  BlogColor,
  BlogContentBlock,
  BlogInlineToken,
  BlogPost,
  BlogSection,
  RawSheetBlogRecord
} from '../models/blog.model';

const VISUAL_COLORS: readonly BlogColor[] = ['orange', 'teal', 'gold', 'navy', 'coral', 'mint'];

const CATEGORY_ICON_MAP: Record<string, string> = {
  marketing: 'target',
  'meta ads': 'chart',
  'social media': 'calendar',
  creative: 'design',
  video: 'film',
  reels: 'film',
  website: 'browser',
  seo: 'search'
};

export interface ResolvedImageInfo {
  candidates: string[];
  isGoogleDrive: boolean;
  driveFileId: string | null;
}

/**
 * Extracts a Google Drive file ID from common Google Drive sharing or direct URLs.
 */
export function extractGoogleDriveFileId(rawUrl: string): string | null {
  const url = rawUrl.trim();
  if (!url) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const isDriveHost =
    host === 'drive.google.com' ||
    host === 'docs.google.com' ||
    host === 'lh3.googleusercontent.com';

  if (!isDriveHost) {
    return null;
  }

  // Pattern 1: /file/d/<FILE_ID>/... or /d/<FILE_ID>
  const pathMatch = parsed.pathname.match(/\/d\/([a-zA-Z0-9_-]{10,80})/);
  if (pathMatch?.[1]) {
    return pathMatch[1];
  }

  // Pattern 2: ?id=<FILE_ID> (open?id=..., uc?id=..., thumbnail?id=...)
  const idParam = parsed.searchParams.get('id');
  if (idParam && /^[a-zA-Z0-9_-]{10,80}$/.test(idParam.trim())) {
    return idParam.trim();
  }

  return null;
}

/**
 * Resolves a cover image URL into safe HTTPS candidate URLs.
 * Rejects unsafe protocols (javascript:, data:, http:).
 * For Google Drive sharing links, expands to public display candidates
 * while allowing clean fallback to branded graphics on load failure.
 */
export function resolveBlogImageCandidates(rawUrl: string | undefined | null): ResolvedImageInfo {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) {
    return { candidates: [], isGoogleDrive: false, driveFileId: null };
  }

  // Allow safe local relative asset paths
  if (trimmed.startsWith('assets/') || trimmed.startsWith('/assets/')) {
    return { candidates: [trimmed], isGoogleDrive: false, driveFileId: null };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { candidates: [], isGoogleDrive: false, driveFileId: null };
  }

  if (parsed.protocol !== 'https:') {
    return { candidates: [], isGoogleDrive: false, driveFileId: null };
  }

  const driveId = extractGoogleDriveFileId(trimmed);
  if (driveId) {
    const candidates = [
      `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveId)}&sz=w1200`,
      `https://lh3.googleusercontent.com/d/${encodeURIComponent(driveId)}=w1200`,
      `https://drive.google.com/uc?export=view&id=${encodeURIComponent(driveId)}`
    ];
    return {
      candidates,
      isGoogleDrive: true,
      driveFileId: driveId
    };
  }

  return {
    candidates: [parsed.toString()],
    isGoogleDrive: false,
    driveFileId: null
  };
}

/**
 * Picks a cohesive fallback color and icon based on category and index.
 */
export function deriveBlogVisualTheme(
  category: string,
  index: number = 0
): { color: BlogColor; icon: string } {
  const normalizedCat = category.trim().toLowerCase();
  const matchedEntry = Object.entries(CATEGORY_ICON_MAP).find(([key]) =>
    normalizedCat.includes(key)
  );
  const icon = matchedEntry ? matchedEntry[1] : 'spark';
  const color = VISUAL_COLORS[Math.abs(index) % VISUAL_COLORS.length];
  return { color, icon };
}

/**
 * Formats an ISO/sheet date string into a readable date for display.
 */
export function formatPublishedDate(rawDate: string | undefined | null): string {
  const trimmed = String(rawDate ?? '').trim();
  if (!trimmed) {
    return '';
  }

  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    const utcDate = new Date(Date.UTC(year, month, day));
    if (!Number.isNaN(utcDate.getTime())) {
      return new Intl.DateTimeFormat('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC'
      }).format(utcDate);
    }
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    }).format(parsed);
  }

  return trimmed;
}

/**
 * Parses inline markdown (**bold**, *italic*, `code`) into safe text tokens
 * without injecting raw HTML or bypassing Angular sanitization.
 */
export function parseInlineTokens(text: string): BlogInlineToken[] {
  const tokens: BlogInlineToken[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ text: text.slice(lastIndex, match.index), style: 'plain' });
    }
    const raw = match[0];
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push({ text: raw.slice(2, -2), style: 'bold' });
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push({ text: raw.slice(1, -1), style: 'code' });
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push({ text: raw.slice(1, -1), style: 'italic' });
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push({ text: text.slice(lastIndex), style: 'plain' });
  }

  return tokens.length > 0 ? tokens : [{ text, style: 'plain' }];
}

/**
 * Safely parses plain text or Markdown article content into structured blocks.
 * Never interprets or renders HTML tags as DOM nodes.
 */
export function parseSafeBlogBlocks(
  content: string | undefined | null,
  fallbackSections?: BlogSection[]
): BlogContentBlock[] {
  const normalized = String(content ?? '').replace(/\r\n/g, '\n').trim();

  if (!normalized && fallbackSections && fallbackSections.length > 0) {
    const blocks: BlogContentBlock[] = [];
    for (const sec of fallbackSections) {
      if (sec.heading.trim()) {
        blocks.push({ type: 'heading', level: 3, tokens: parseInlineTokens(sec.heading.trim()) });
      }
      if (sec.paragraph.trim()) {
        blocks.push({ type: 'paragraph', tokens: parseInlineTokens(sec.paragraph.trim()) });
      }
    }
    return blocks;
  }

  if (!normalized) {
    return [];
  }

  const lines = normalized.split('\n');
  const rawBlocks: Array<
    | { kind: 'heading'; level: 2 | 3; text: string }
    | { kind: 'list'; items: string[] }
    | { kind: 'paragraph'; lineCount: number; text: string }
  > = [];

  let paragraphLines: string[] = [];
  let listItems: string[] = [];

  const flushParagraph = (): void => {
    if (paragraphLines.length > 0) {
      const joined = paragraphLines.join(' ').trim();
      if (joined) {
        rawBlocks.push({
          kind: 'paragraph',
          lineCount: paragraphLines.length,
          text: joined
        });
      }
      paragraphLines = [];
    }
  };

  const flushList = (): void => {
    if (listItems.length > 0) {
      rawBlocks.push({ kind: 'list', items: listItems });
      listItems = [];
    }
  };

  for (const rawLine of lines) {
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
      const level = headingMatch[1].length <= 2 ? 2 : 3;
      rawBlocks.push({
        kind: 'heading',
        level,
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

  return rawBlocks.map((block, index) => {
    if (block.kind === 'heading') {
      return {
        type: 'heading',
        level: block.level,
        tokens: parseInlineTokens(block.text)
      };
    }

    if (block.kind === 'list') {
      return {
        type: 'list',
        items: block.items.map(item => parseInlineTokens(item))
      };
    }

    const hasNextBlock = index < rawBlocks.length - 1;
    if (hasNextBlock && isLikelyPlainTextHeading(block.text, block.lineCount)) {
      return {
        type: 'heading',
        level: 3,
        tokens: parseInlineTokens(block.text)
      };
    }

    return {
      type: 'paragraph',
      tokens: parseInlineTokens(block.text)
    };
  });
}

function isLikelyPlainTextHeading(text: string, lineCount: number): boolean {
  if (lineCount !== 1) {
    return false;
  }
  const trimmed = text.trim();
  if (trimmed.length < 6 || trimmed.length > 85) {
    return false;
  }
  // Reject HTML-like tags or normal sentences ending with period/semicolon/comma
  if (trimmed.startsWith('<') || /[.;,]$/.test(trimmed)) {
    return false;
  }
  // Multi-sentence text is a paragraph, not a heading
  if (/\.\s+[A-Z]/.test(trimmed)) {
    return false;
  }
  return true;
}

/**
 * Maps a raw Google Sheet record (case-insensitive column names) to a BlogPost,
 * returning null if the row is not Published or lacks a title.
 */
export function mapSheetRecordToBlogPost(
  raw: RawSheetBlogRecord,
  index: number
): BlogPost | null {
  const lookup = (key: string): string => {
    const target = key.toLowerCase();
    for (const [prop, val] of Object.entries(raw)) {
      if (prop.trim().toLowerCase() === target) {
        return val === null || val === undefined ? '' : String(val).trim();
      }
    }
    return '';
  };

  const status = lookup('status').toLowerCase();
  if (status !== 'published') {
    return null;
  }

  const title = lookup('title');
  if (!title) {
    return null;
  }

  const rawId = lookup('id');
  const rawSlug = lookup('slug');
  const slug = sanitizeSlug(rawSlug || rawId || title, index + 1);
  const id = rawId || slug;
  const excerpt = lookup('excerpt');
  const content = lookup('content');
  const category = lookup('category') || 'Marketing';
  const rawImageUrl = lookup('imageurl');
  const resolvedImg = resolveBlogImageCandidates(rawImageUrl);
  const imageUrl = resolvedImg.candidates.length > 0 ? rawImageUrl : '';
  const imageAlt = lookup('imagealt') || title;
  const author = lookup('author') || 'Growth Marketing Team';
  const publishedAt = lookup('publishedat');
  const rawFeatured = lookup('featured').toLowerCase();
  const featured = rawFeatured === 'true' || rawFeatured === 'yes' || rawFeatured === '1';
  const seoDescription = lookup('seodescription') || excerpt || title;
  const visual = deriveBlogVisualTheme(category, index);

  return {
    id,
    slug,
    title,
    excerpt,
    content,
    category,
    imageUrl,
    imageAlt,
    author,
    publishedAt,
    status: 'Published',
    featured,
    seoDescription,
    color: visual.color,
    icon: visual.icon
  };
}

function sanitizeSlug(raw: string, fallbackNum: number): string {
  const slug = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || `article-${fallbackNum}`;
}

