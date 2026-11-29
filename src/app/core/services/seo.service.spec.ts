import { TestBed } from '@angular/core/testing';
import { DOCUMENT } from '@angular/common';
import { SeoService, SITE_ORIGIN } from './seo.service';
import { BlogPost } from '../models/blog.model';

describe('SeoService', () => {
  let service: SeoService;
  let doc: Document;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(SeoService);
    doc = TestBed.inject(DOCUMENT);
  });

  afterEach(() => {
    service.clearBlogPostingSchema();
  });

  it('sets unique title, description, canonical link, and Organization JSON-LD without fake data', () => {
    service.setPageMeta({
      title: 'Services | Growth Marketing Agency',
      description: 'Explore our five digital marketing and website services.',
      path: '/services'
    });

    expect(doc.title).toBe('Services | Growth Marketing Agency');

    const canonical = doc.querySelector('link[rel="canonical"]') as HTMLLinkElement;
    expect(canonical).toBeTruthy();
    expect(canonical.getAttribute('href')).toBe(`${SITE_ORIGIN}/services`);

    const orgScript = doc.querySelector('script[data-schema="organization"]');
    expect(orgScript).toBeTruthy();
    const orgText = orgScript?.textContent ?? '';
    expect(orgText).toContain('Growth Marketing Agency');
    expect(orgText).not.toContain('aggregateRating');
    expect(orgText).not.toContain('streetAddress');
  });

  it('injects BlogPosting JSON-LD for published articles and clears it on other routes', () => {
    const samplePost: BlogPost = {
      id: '10',
      slug: 'meta-ads-guide',
      title: 'Meta Ads Guide 2026',
      excerpt: 'Practical Meta Ads foundations.',
      content: '## Start Clear\n\nTarget the right audience.',
      category: 'Marketing',
      imageUrl: 'https://cdn.example.com/meta-ads.webp',
      imageAlt: 'Meta Ads Guide cover',
      author: 'Vrund',
      publishedAt: '2026-11-29',
      status: 'Published',
      featured: true,
      seoDescription: 'Practical Meta Ads foundations for growing brands.',
      color: 'orange',
      icon: 'chart'
    };

    service.setPageMeta({
      title: `${samplePost.title} | Growth Marketing Agency`,
      description: samplePost.seoDescription,
      path: `/blog/${samplePost.slug}`,
      type: 'article',
      imageUrl: samplePost.imageUrl
    });
    service.setBlogPostingSchema(samplePost);

    const blogLd = doc.querySelector('script[data-schema="blog-posting"]');
    expect(blogLd).toBeTruthy();
    const parsed = JSON.parse(blogLd?.textContent || '{}');
    expect(parsed['@type']).toBe('BlogPosting');
    expect(parsed.headline).toBe('Meta Ads Guide 2026');
    expect(parsed.url).toBe(`${SITE_ORIGIN}/blog/meta-ads-guide`);
    expect(parsed.datePublished).toBe('2026-11-29');

    service.setPageMeta({
      title: 'Blog | Growth Marketing Agency',
      description: 'Blog list',
      path: '/blog'
    });
    expect(doc.querySelector('script[data-schema="blog-posting"]')).toBeNull();
  });
});

