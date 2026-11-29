import {
  Component,
  OnInit,
  OnDestroy,
  DestroyRef,
  inject,
  signal,
  computed,
  input,
  effect,
  ChangeDetectionStrategy
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { WaveCanvasComponent } from '../../shared/components/wave-canvas/wave-canvas.component';
import { BlogCoverComponent } from '../../shared/components/blog-cover/blog-cover.component';
import { GlassTiltDirective } from '../../shared/directives/glass-tilt.directive';
import { BlogService } from '../../core/services/blog.service';
import { SeoService } from '../../core/services/seo.service';
import { BlogContentBlock, BlogPost } from '../../core/models/blog.model';
import {
  formatPublishedDate,
  parseSafeBlogBlocks
} from '../../core/utils/blog-content.utils';

@Component({
  selector: 'app-blog-article',
  standalone: true,
  imports: [RouterLink, WaveCanvasComponent, BlogCoverComponent, GlassTiltDirective],
  templateUrl: './blog-article.component.html',
  styleUrl: './blog-article.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BlogArticleComponent implements OnInit, OnDestroy {
  private readonly blogService = inject(BlogService);
  private readonly seoService = inject(SeoService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  readonly slug = input<string | undefined>(undefined);
  readonly routeSlug = signal<string>('');

  readonly loadState = this.blogService.loadState;
  readonly errorMessage = this.blogService.errorMessage;
  readonly posts = this.blogService.posts;

  readonly activeSlug = computed<string>(() =>
    (this.routeSlug() || this.slug() || '').trim()
  );

  readonly post = computed<BlogPost | null>(() => {
    const target = this.activeSlug();
    if (!target) {
      return null;
    }
    this.posts();
    return this.blogService.getPostBySlug(target) ?? null;
  });

  readonly blocks = computed<BlogContentBlock[]>(() => {
    const current = this.post();
    return current ? parseSafeBlogBlocks(current.content, current.sections) : [];
  });

  readonly formattedDate = computed<string>(() => {
    const current = this.post();
    return current ? formatPublishedDate(current.publishedAt) : '';
  });

  readonly readingTimeMinutes = computed<number>(() => {
    const current = this.post();
    if (!current) {
      return 1;
    }
    const sectionWords = current.sections
      ? current.sections.map(s => `${s.heading} ${s.paragraph}`).join(' ')
      : '';
    const allText = `${current.title} ${current.excerpt} ${current.content} ${sectionWords}`.trim();
    const wordCount = allText ? allText.split(/\s+/).length : 0;
    return Math.max(1, Math.ceil(wordCount / 180));
  });

  readonly relatedPosts = computed<BlogPost[]>(() => {
    const current = this.post();
    if (!current) {
      return [];
    }
    return this.posts()
      .filter(p => p.slug !== current.slug)
      .slice(0, 3);
  });

  constructor() {
    effect(() => {
      const current = this.post();
      const state = this.loadState();
      const slugVal = this.activeSlug();

      if (current) {
        this.seoService.setPageMeta({
          title: `${current.title} | Growth Marketing Agency`,
          description: current.seoDescription || current.excerpt || current.title,
          path: `/blog/${current.slug}`,
          type: 'article',
          imageUrl: current.imageUrl
        });
        this.seoService.setBlogPostingSchema(current);
      } else if (state === 'loaded' && slugVal) {
        this.seoService.clearBlogPostingSchema();
        this.seoService.setPageMeta({
          title: 'Article Not Found | Growth Marketing Agency',
          description: 'The requested article could not be found or is no longer published.',
          path: `/blog/${slugVal}`,
          robots: 'noindex, nofollow'
        });
      }
    });
  }

  ngOnInit(): void {
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => {
        this.routeSlug.set(params.get('slug') ?? '');
      });

    void this.blogService.loadPosts();
  }

  retryLoad(): void {
    void this.blogService.loadPosts(true);
  }

  ngOnDestroy(): void {
    this.seoService.clearBlogPostingSchema();
  }
}

