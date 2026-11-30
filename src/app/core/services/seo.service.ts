import { Injectable, Inject, PLATFORM_ID, inject } from '@angular/core';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Title, Meta } from '@angular/platform-browser';
import { BlogPost } from '../models/blog.model';
import { resolveBlogImageCandidates } from '../utils/blog-content.utils';
import { AnalyticsService } from './analytics.service';

export const SITE_ORIGIN = 'https://growthmarketingservice.com';
export const SITE_NAME = 'Growth Marketing Agency';
export const DEFAULT_SOCIAL_IMAGE = `${SITE_ORIGIN}/assets/images/growth-logo.png`;

export interface PageSeoOptions {
  title: string;
  description: string;
  path?: string;
  type?: 'website' | 'article';
  imageUrl?: string;
  robots?: string;
}

@Injectable({
  providedIn: 'root'
})
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);
  private readonly analytics = inject(AnalyticsService, { optional: true });
  private readonly isBrowser: boolean;

  constructor(@Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  setPageMeta(titleOrOptions: string | PageSeoOptions, legacyDescription?: string): void {
    const opts: PageSeoOptions =
      typeof titleOrOptions === 'string'
        ? {
            title: titleOrOptions,
            description: legacyDescription ?? '',
            path: '/'
          }
        : titleOrOptions;

    const canonicalUrl = this.buildCanonicalUrl(opts.path ?? '/');
    const type = opts.type ?? 'website';
    const robots = this.isPreviewDeploymentHost() ? 'noindex, nofollow' : (opts.robots ?? 'index, follow');
      const imageUrl = this.resolveSocialImage(opts.imageUrl);

      this.title.setTitle(opts.title);
      this.meta.updateTag({ name: 'description', content: opts.description });
      this.meta.updateTag({ name: 'robots', content: robots });

      this.meta.updateTag({ property: 'og:site_name', content: SITE_NAME });
      this.meta.updateTag({ property: 'og:type', content: type });
      this.meta.updateTag({ property: 'og:url', content: canonicalUrl });
      this.meta.updateTag({ property: 'og:title', content: opts.title });
      this.meta.updateTag({ property: 'og:description', content: opts.description });
      this.meta.updateTag({ property: 'og:image', content: imageUrl });

      this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
      this.meta.updateTag({ name: 'twitter:title', content: opts.title });
      this.meta.updateTag({ name: 'twitter:description', content: opts.description });
      this.meta.updateTag({ name: 'twitter:image', content: imageUrl });

      this.setCanonicalLink(canonicalUrl);
      this.ensureOrganizationSchema();

      if(type !== 'article') {
      this.clearBlogPostingSchema();
    }

    this.analytics?.trackPageView(opts.path ?? '/', opts.title);
  }

  /**
   * Adds or updates verified Organization + WebSite JSON-LD structured data.
   * Uses strictly verified business details (no fabricated address, phone, or ratings).
   */
  ensureOrganizationSchema(): void {
    const schema = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Organization',
          '@id': `${SITE_ORIGIN}/#organization`,
          name: SITE_NAME,
          url: `${SITE_ORIGIN}/`,
          logo: {
            '@type': 'ImageObject',
            url: DEFAULT_SOCIAL_IMAGE
          },
          description:
            'Digital marketing, Meta Ads, social media marketing, short-form video reels, creative design, and company website development for growing businesses.',
          hasOfferCatalog: {
            '@type': 'OfferCatalog',
            name: 'Digital Marketing & Website Services',
            itemListElement: [
              { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Social Media Marketing' } },
              { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Meta Ads' } },
              { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Video & Reels Production' } },
              { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Creative Design' } },
              { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Company Website Development' } }
            ]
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

    this.upsertJsonLd('organization', schema);
  }

  /**
   * Injects BlogPosting JSON-LD structured data for an individual published article.
   */
  setBlogPostingSchema(post: BlogPost): void {
    const articleUrl = this.buildCanonicalUrl(`/blog/${post.slug}`);
    const imageUrl = this.resolveSocialImage(post.imageUrl);
    const authorName = post.author?.trim() || SITE_NAME;
    const isBrandAuthor = authorName.toLowerCase().includes('growth marketing');

    const schema: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: post.title,
      description: post.seoDescription || post.excerpt || post.title,
      url: articleUrl,
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': articleUrl
      },
      articleSection: post.category,
      image: [imageUrl],
      author: {
        '@type': isBrandAuthor ? 'Organization' : 'Person',
        name: authorName
      },
      publisher: {
        '@type': 'Organization',
        '@id': `${SITE_ORIGIN}/#organization`,
        name: SITE_NAME,
        logo: {
          '@type': 'ImageObject',
          url: DEFAULT_SOCIAL_IMAGE
        }
      }
    };

    if (post.publishedAt && /^\d{4}-\d{2}-\d{2}/.test(post.publishedAt.trim())) {
      schema['datePublished'] = post.publishedAt.trim();
    }

    this.upsertJsonLd('blog-posting', schema);
  }

  clearBlogPostingSchema(): void {
    const existing = this.document.querySelector('script[data-schema="blog-posting"]');
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }
  }

  buildCanonicalUrl(path: string): string {
    const cleaned = String(path || '/').split('?')[0].split('#')[0].trim();
    if (!cleaned || cleaned === '/') {
      return `${SITE_ORIGIN}/`;
    }
    const normalized = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
    return `${SITE_ORIGIN}${normalized.replace(/\/+$/, '')}`;
  }

  private resolveSocialImage(rawUrl?: string): string {
    const trimmed = String(rawUrl ?? '').trim();
    if (!trimmed) {
      return DEFAULT_SOCIAL_IMAGE;
    }
    if (trimmed.startsWith('assets/') || trimmed.startsWith('/assets/')) {
      const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
      return `${SITE_ORIGIN}${cleanPath}`;
    }
    const resolved = resolveBlogImageCandidates(trimmed);
    return resolved.candidates[0] || DEFAULT_SOCIAL_IMAGE;
  }

  private setCanonicalLink(url: string): void {
    let linkEl = this.document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!linkEl) {
      linkEl = this.document.createElement('link');
      linkEl.setAttribute('rel', 'canonical');
      this.document.head.appendChild(linkEl);
    }
    linkEl.setAttribute('href', url);
  }

  private upsertJsonLd(schemaKey: string, payload: unknown): void {
    let scriptEl = this.document.querySelector(
      `script[type="application/ld+json"][data-schema="${schemaKey}"]`
    ) as HTMLScriptElement | null;

    if (!scriptEl) {
      scriptEl = this.document.createElement('script');
      scriptEl.setAttribute('type', 'application/ld+json');
      scriptEl.setAttribute('data-schema', schemaKey);
      this.document.head.appendChild(scriptEl);
    }
    scriptEl.textContent = JSON.stringify(payload);
  }

  private isPreviewDeploymentHost(): boolean {
    if (!this.isBrowser || typeof window === 'undefined') {
      return false;
    }
    if ((window as unknown as Record<string, unknown>)['__GMS_PRERENDER__'] === true) {
      return false;
    }
    return /\.vercel\.app$/i.test(window.location.hostname);
  }
}
