import { Injectable, Inject, PLATFORM_ID, inject, signal, computed } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Observable, firstValueFrom } from 'rxjs';
import {
  BlogDataSource,
  BlogLoadState,
  BlogPost,
  RawSheetBlogRecord
} from '../models/blog.model';
import { INTEGRATION_CONFIG } from '../config/integration.config';
import { AppsScriptBridgeService, BridgeError } from './apps-script-bridge.service';
import { mapSheetRecordToBlogPost } from '../utils/blog-content.utils';
import { BLOG_POSTS } from '../../features/blog/data/blog-data';
import { PUBLISHED_BLOGS_SNAPSHOT } from '../data/published-blogs.snapshot';

/**
 * Interface for blog data source adapter.
 * Allows swapping data sources (Google Sheets bridge, custom test adapter)
 * without modifying component UI code.
 */
export interface BlogDataSourceAdapter {
  fetchPosts(): Observable<BlogPost[]>;
}

interface CachedBlogPayload {
  cachedAt: number;
  posts: BlogPost[];
}

interface AppsScriptBlogsResponse {
  ok?: boolean;
  posts?: RawSheetBlogRecord[];
  fetchedAt?: string;
  code?: string;
  error?: string;
}

const BLOG_CACHE_STORAGE_KEY = 'gms_published_blogs_cache_v1';
const DEFAULT_CATEGORIES = ['All', 'Marketing', 'Social Media', 'Creative'] as const;

@Injectable({
  providedIn: 'root'
})
export class BlogService {
  private readonly config = inject(INTEGRATION_CONFIG);
  private readonly bridge = inject(AppsScriptBridgeService);
  private readonly isBrowser: boolean;

  private readonly _posts = signal<BlogPost[]>([]);
  private readonly _loadState = signal<BlogLoadState>('idle');
  private readonly _errorMessage = signal<string | null>(null);
  private readonly _dataSource = signal<BlogDataSource>('none');
  private readonly _lastFetchedAt = signal<number | null>(null);

  readonly posts = this._posts.asReadonly();
  readonly loadState = this._loadState.asReadonly();
  readonly errorMessage = this._errorMessage.asReadonly();
  readonly dataSource = this._dataSource.asReadonly();
  readonly lastFetchedAt = this._lastFetchedAt.asReadonly();

  readonly availableCategories = computed<string[]>(() => {
    const categories = new Set<string>(DEFAULT_CATEGORIES);
    for (const post of this._posts()) {
      const cat = post.category.trim();
      if (cat) {
        categories.add(cat);
      }
    }
    return Array.from(categories);
  });

  private inFlightLoad: Promise<BlogPost[]> | null = null;
  private customAdapter: BlogDataSourceAdapter | null = null;

  constructor(@Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  /**
   * Loads published blog posts from the Google Sheets backend (with TTL caching).
   * Explicitly distinguishes live Sheets data, empty Sheet state, errors,
   * and local development preview fallback (never silently masking Sheet errors).
   */
  async loadPosts(forceRefresh = false): Promise<BlogPost[]> {
    const ttlMs = Math.max(0, this.config.blogCacheTtlMs ?? 5 * 60 * 1000);
    const now = Date.now();

    if (
      !forceRefresh &&
      this._loadState() === 'loaded' &&
      this._dataSource() === 'sheets' &&
      this._lastFetchedAt() !== null &&
      now - (this._lastFetchedAt() as number) < ttlMs
    ) {
      return this._posts();
    }

    if (this.inFlightLoad && !forceRefresh) {
      return this.inFlightLoad;
    }

    if (this.customAdapter) {
      return this.loadFromCustomAdapter(this.customAdapter);
    }

    if (!forceRefresh && this.isPrerenderMode() && PUBLISHED_BLOGS_SNAPSHOT.length > 0) {
      const snapshotPosts = this.mapAndSortRecords(PUBLISHED_BLOGS_SNAPSHOT);
      this._posts.set(snapshotPosts);
      this._dataSource.set('sheets');
      this._loadState.set('loaded');
      this._errorMessage.set(null);
      this._lastFetchedAt.set(now);
      return snapshotPosts;
    }

    if (!forceRefresh && this.bridge.isConfigured()) {
      const cached = this.readSessionCache(ttlMs);
      if (cached) {
        this._posts.set(cached.posts);
        this._dataSource.set('sheets');
        this._loadState.set('loaded');
        this._errorMessage.set(null);
        this._lastFetchedAt.set(cached.cachedAt);
        return cached.posts;
      }
    }

    if (!this.bridge.isConfigured()) {
      if (this.config.allowDevMockFallback) {
        this._posts.set(BLOG_POSTS);
        this._dataSource.set('dev-fallback');
        this._loadState.set('loaded');
        this._errorMessage.set(null);
        this._lastFetchedAt.set(now);
        return BLOG_POSTS;
      }

      if (PUBLISHED_BLOGS_SNAPSHOT.length > 0) {
        const snapshotPosts = this.mapAndSortRecords(PUBLISHED_BLOGS_SNAPSHOT);
        this._posts.set(snapshotPosts);
        this._dataSource.set('sheets');
        this._loadState.set('loaded');
        this._errorMessage.set(null);
        this._lastFetchedAt.set(now);
        return snapshotPosts;
      }

      this._posts.set([]);
      this._dataSource.set('none');
      this._loadState.set('error');
      this._errorMessage.set(
        'Blog publishing backend is not configured yet. Please complete the Google Apps Script setup.'
      );
      return [];
    }

    this._loadState.set('loading');
    this._errorMessage.set(null);

    const loadPromise = this.fetchFromAppsScript()
      .then(posts => {
        this._posts.set(posts);
        this._dataSource.set('sheets');
        this._loadState.set('loaded');
        this._errorMessage.set(null);
        const timestamp = Date.now();
        this._lastFetchedAt.set(timestamp);
        this.writeSessionCache(posts, timestamp);
        return posts;
      })
      .catch((err: unknown) => {
        const message =
          err instanceof BridgeError
            ? err.message
            : 'Unable to load blog articles right now. Please try again.';
        this._posts.set([]);
        this._dataSource.set('sheets');
        this._loadState.set('error');
        this._errorMessage.set(message);
        return [];
      })
      .finally(() => {
        if (this.inFlightLoad === loadPromise) {
          this.inFlightLoad = null;
        }
      });

    this.inFlightLoad = loadPromise;
    return loadPromise;
  }

  /**
   * Returns top featured posts for the home page preview, prioritizing `featured: true`.
   */
  getFeaturedPosts(limit: number = 3): BlogPost[] {
    const all = this._posts();
    const featured = all.filter(p => p.featured);
    const nonFeatured = all.filter(p => !p.featured);
    return [...featured, ...nonFeatured].slice(0, limit);
  }

  /**
   * Finds a blog post by its unique slug or id.
   */
  getPostById(idOrSlug: string): BlogPost | undefined {
    const target = idOrSlug.trim().toLowerCase();
    if (!target) {
      return undefined;
    }
    return this._posts().find(
      p => p.slug.toLowerCase() === target || p.id.toLowerCase() === target
    );
  }

  getPostBySlug(slug: string): BlogPost | undefined {
    return this.getPostById(slug);
  }

  /**
   * Filters published posts by category and text search term.
   */
  filterPosts(category: string, query: string): BlogPost[] {
    const term = query.trim().toLowerCase();
    return this._posts().filter(post => {
      const matchCategory = category === 'All' || post.category.toLowerCase() === category.toLowerCase();
      const sectionText = post.sections
        ? post.sections.map(s => `${s.heading} ${s.paragraph}`).join(' ')
        : '';
      const searchable = [
        post.id,
        post.slug,
        post.title,
        post.excerpt,
        post.category,
        post.author,
        post.content,
        sectionText
      ]
        .join(' ')
        .toLowerCase();
      const matchTerm = !term || searchable.includes(term);
      return matchCategory && matchTerm;
    });
  }

  /**
   * Extension point for custom data source adapters (used in tests or alternate transports).
   */
  setAdapter(adapter: BlogDataSourceAdapter | null): void {
    this.customAdapter = adapter;
    if (adapter) {
      void this.loadFromCustomAdapter(adapter);
    }
  }

  clearCache(): void {
    this._lastFetchedAt.set(null);
    if (this.isBrowser && typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.removeItem(BLOG_CACHE_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  }

  private async fetchFromAppsScript(): Promise<BlogPost[]> {
    try {
      const response = await this.bridge.invoke<AppsScriptBlogsResponse>('getPublishedBlogs');
      if (!response || response.ok !== true || !Array.isArray(response.posts)) {
        throw new BridgeError(
          response?.code || 'INVALID_RESPONSE',
          response?.error || 'Could not load articles from Google Sheets.'
        );
      }

      return this.mapAndSortRecords(response.posts);
    } catch (err) {
      // On Vercel preview URLs (not in Bridge.html ALLOWED_ORIGINS), fall back cleanly to read-only seo-feed
      if (this.isPreviewHost() && this.config.appsScriptDeploymentUrl) {
        const previewPosts = await this.fetchReadOnlySeoFeed(this.config.appsScriptDeploymentUrl);
        if (previewPosts) {
          return previewPosts;
        }
      }
      throw err;
    }
  }

  private isPreviewHost(): boolean {
    return (
      this.isBrowser &&
      typeof window !== 'undefined' &&
      /\.vercel\.app$/i.test(window.location.hostname)
    );
  }

  private async fetchReadOnlySeoFeed(deploymentUrl: string): Promise<BlogPost[] | null> {
    try {
      const url = new URL(deploymentUrl);
      url.searchParams.set('mode', 'seo-feed');
      const res = await fetch(url.toString(), { method: 'GET', redirect: 'follow' });
      if (!res.ok) {
        return null;
      }
      const data = (await res.json()) as AppsScriptBlogsResponse;
      if (!data || data.ok !== true || !Array.isArray(data.posts)) {
        return null;
      }
      return this.mapAndSortRecords(data.posts);
    } catch {
      return null;
    }
  }

  private mapAndSortRecords(records: RawSheetBlogRecord[]): BlogPost[] {
    const mapped: BlogPost[] = [];
      records.forEach((raw, idx) => {
        const post = mapSheetRecordToBlogPost(raw, idx);
        if (post) {
          mapped.push(post);
        }
      });

      // Sort featured first, then newest PublishedAt descending when parseable
      return mapped.sort((a, b) => {
        if (a.featured !== b.featured) {
          return a.featured ? -1 : 1;
        }
        const timeA = a.publishedAt ? Date.parse(a.publishedAt) : Number.NaN;
        const timeB = b.publishedAt ? Date.parse(b.publishedAt) : Number.NaN;
        if (!Number.isNaN(timeA) && !Number.isNaN(timeB)) {
          return timeB - timeA;
        }
        return 0;
      });
    }

  private isPrerenderMode(): boolean {
      return(
        this.isBrowser &&
          typeof window !== 'undefined' &&
          (window as unknown as Record<string, unknown>)['__GMS_PRERENDER__'] === true
    );
  }

  private async loadFromCustomAdapter(adapter: BlogDataSourceAdapter): Promise<BlogPost[]> {
    this._loadState.set('loading');
    this._errorMessage.set(null);
    try {
      const posts = await firstValueFrom(adapter.fetchPosts());
      const published = posts.filter(p => String(p.status).trim().toLowerCase() === 'published');
      this._posts.set(published);
      this._dataSource.set('sheets');
      this._loadState.set('loaded');
      this._lastFetchedAt.set(Date.now());
      return published;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load blog posts.';
      this._posts.set([]);
      this._loadState.set('error');
      this._errorMessage.set(message);
      return [];
    }
  }

  private readSessionCache(ttlMs: number): CachedBlogPayload | null {
    if (!this.isBrowser || typeof sessionStorage === 'undefined' || ttlMs <= 0) {
      return null;
    }
    try {
      const raw = sessionStorage.getItem(BLOG_CACHE_STORAGE_KEY);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw) as CachedBlogPayload;
      if (
        !parsed ||
        typeof parsed.cachedAt !== 'number' ||
        !Array.isArray(parsed.posts) ||
        Date.now() - parsed.cachedAt >= ttlMs
      ) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  private writeSessionCache(posts: BlogPost[], cachedAt: number): void {
    if (!this.isBrowser || typeof sessionStorage === 'undefined') {
      return;
    }
    try {
      const payload: CachedBlogPayload = { cachedAt, posts };
      sessionStorage.setItem(BLOG_CACHE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }
}
