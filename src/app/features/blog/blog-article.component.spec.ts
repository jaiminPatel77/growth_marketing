import { TestBed } from '@angular/core/testing';
import { provideRouter, ActivatedRoute, convertToParamMap } from '@angular/router';
import { DOCUMENT } from '@angular/common';
import { of } from 'rxjs';
import { signal } from '@angular/core';
import { BlogArticleComponent } from './blog-article.component';
import { BlogService } from '../../core/services/blog.service';
import { BlogPost } from '../../core/models/blog.model';

describe('BlogArticleComponent', () => {
  const samplePosts: BlogPost[] = [
    {
      id: '1',
      slug: 'website-strategy-2026',
      title: 'Why Every Business Needs a Professional Website',
      excerpt: 'Turn visitors into genuine enquiries.',
      content: '## Why It Matters\n\nA clear website builds instant credibility.',
      category: 'Website Development',
      imageUrl: '',
      imageAlt: 'Website strategy cover',
      author: 'Growth Marketing Agency',
      publishedAt: '2026-11-29',
      status: 'Published',
      featured: true,
      seoDescription: 'Build trust and generate enquiries with a professional company website.',
      color: 'orange',
      icon: 'browser'
    },
    {
      id: '2',
      slug: 'meta-ads-basics',
      title: 'Before You Run Meta Ads',
      excerpt: 'Start with clear offers.',
      content: 'Focus on your offer first.',
      category: 'Marketing',
      imageUrl: '',
      imageAlt: 'Meta ads cover',
      author: 'Growth Marketing Agency',
      publishedAt: '2026-11-20',
      status: 'Published',
      featured: false,
      seoDescription: 'Meta Ads basics.',
      color: 'teal',
      icon: 'chart'
    }
  ];

  function setup(slug: string): { doc: Document } {
    const mockBlogService = {
      posts: signal(samplePosts),
      loadState: signal<'loaded'>('loaded'),
      errorMessage: signal<string | null>(null),
      loadPosts: vi.fn(async () => samplePosts),
      getPostBySlug: vi.fn((s: string) => samplePosts.find(p => p.slug === s))
    };

    TestBed.configureTestingModule({
      imports: [BlogArticleComponent],
      providers: [
        provideRouter([]),
        { provide: BlogService, useValue: mockBlogService },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ slug }))
          }
        }
      ]
    });

    return { doc: TestBed.inject(DOCUMENT) };
  }

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('renders article H1, full body text, ordinary crawlable links, and BlogPosting schema', async () => {
    const { doc } = setup('website-strategy-2026');
    const fixture = TestBed.createComponent(BlogArticleComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Why Every Business Needs a Professional Website');
    expect(el.textContent).toContain('A clear website builds instant credibility.');

    const relatedLinks = Array.from(el.querySelectorAll('a.blog-card'));
    expect(relatedLinks.length).toBe(1);
    expect(relatedLinks[0].getAttribute('href')).toContain('/blog/meta-ads-basics');

    const schemaScript = doc.querySelector('script[data-schema="blog-posting"]');
    expect(schemaScript?.textContent).toContain('BlogPosting');
  });

  it('sets noindex, nofollow when article slug is not found', async () => {
    const { doc } = setup('non-existent-article');
    const fixture = TestBed.createComponent(BlogArticleComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Article not found');
    const robotsMeta = doc.querySelector('meta[name="robots"]') as HTMLMetaElement;
    expect(robotsMeta.getAttribute('content')).toBe('noindex, nofollow');
  });
});

