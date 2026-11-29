export interface BlogSection {
  heading: string;
  paragraph: string;
}

export type BlogCategory = 'Marketing' | 'Social Media' | 'Creative' | (string & {});
export type BlogColor = 'orange' | 'teal' | 'gold' | 'navy' | 'coral' | 'mint';
export type BlogLoadState = 'idle' | 'loading' | 'loaded' | 'error';
export type BlogDataSource = 'sheets' | 'dev-fallback' | 'none';

export interface BlogInlineToken {
  text: string;
  style: 'plain' | 'bold' | 'italic' | 'code';
}

export interface BlogContentBlock {
  type: 'heading' | 'paragraph' | 'list';
  level?: 2 | 3;
  tokens?: BlogInlineToken[];
  items?: BlogInlineToken[][];
}

export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  category: BlogCategory;
  imageUrl: string;
  imageAlt: string;
  author: string;
  publishedAt: string;
  status: 'Published';
  featured: boolean;
  seoDescription: string;
  color: BlogColor;
  icon: string;
  sections?: BlogSection[];
}

export interface RawSheetBlogRecord {
  [key: string]: unknown;
  id?: unknown;
  ID?: unknown;
  slug?: unknown;
  Slug?: unknown;
  title?: unknown;
  Title?: unknown;
  excerpt?: unknown;
  Excerpt?: unknown;
  content?: unknown;
  Content?: unknown;
  category?: unknown;
  Category?: unknown;
  imageUrl?: unknown;
  ImageURL?: unknown;
  imageAlt?: unknown;
  ImageAlt?: unknown;
  author?: unknown;
  Author?: unknown;
  publishedAt?: unknown;
  PublishedAt?: unknown;
  status?: unknown;
  Status?: unknown;
  featured?: unknown;
  Featured?: unknown;
  seoDescription?: unknown;
  SEODescription?: unknown;
}
