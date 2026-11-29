import {
  Component,
  OnInit,
  DestroyRef,
  inject,
  signal,
  computed,
  input,
  effect,
  ChangeDetectionStrategy
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { WaveCanvasComponent } from '../../shared/components/wave-canvas/wave-canvas.component';
import { ArticleDialogComponent } from '../../shared/components/article-dialog/article-dialog.component';
import { BlogCoverComponent } from '../../shared/components/blog-cover/blog-cover.component';
import { GlassTiltDirective } from '../../shared/directives/glass-tilt.directive';
import { BlogService } from '../../core/services/blog.service';
import { SeoService } from '../../core/services/seo.service';
import { BlogPost } from '../../core/models/blog.model';
import { formatPublishedDate } from '../../core/utils/blog-content.utils';

@Component({
  selector: 'app-blog',
  standalone: true,
  imports: [
    RouterLink,
    FormsModule,
    WaveCanvasComponent,
    ArticleDialogComponent,
    BlogCoverComponent,
    GlassTiltDirective
  ],
  templateUrl: './blog.component.html',
  styleUrl: './blog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BlogComponent implements OnInit {
  private readonly blogService = inject(BlogService);
  private readonly seoService = inject(SeoService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** Route parameter bound automatically when visiting /blog/:slug */
  readonly slug = input<string | undefined>(undefined);

  readonly categories = this.blogService.availableCategories;
  readonly activeCategory = signal<string>('All');
  readonly searchQuery = signal<string>('');
  readonly selectedArticle = signal<BlogPost | null>(null);
  readonly routeSlug = signal<string | undefined>(undefined);
  readonly slugNotFound = signal<boolean>(false);

  readonly posts = this.blogService.posts;
  readonly loadState = this.blogService.loadState;
  readonly errorMessage = this.blogService.errorMessage;
  readonly dataSource = this.blogService.dataSource;

  readonly filteredPosts = computed<BlogPost[]>(() => {
    return this.blogService.filterPosts(
      this.activeCategory(),
      this.searchQuery()
    );
  });

  readonly isSearchOrCategoryActive = computed<boolean>(() => {
    return this.activeCategory() !== 'All' || this.searchQuery().trim().length > 0;
  });

  constructor() {
    effect(() => {
      const targetSlug = (this.routeSlug() ?? this.slug() ?? '').trim();
      const state = this.loadState();
      this.posts();

      if (!targetSlug) {
        this.slugNotFound.set(false);
        return;
      }

      if (state === 'loaded') {
        const matched = this.blogService.getPostBySlug(targetSlug);
        if (matched) {
          this.slugNotFound.set(false);
          this.selectedArticle.set(matched);
          this.seoService.setPageMeta({
            title: `${matched.title} | Growth Marketing Agency`,
            description: matched.seoDescription || matched.excerpt,
            path: `/blog/${matched.slug}`,
            type: 'article',
            imageUrl: matched.imageUrl
          });
          this.seoService.setBlogPostingSchema(matched);
        } else {
          this.selectedArticle.set(null);
          this.slugNotFound.set(true);
        }
      }
    });
  }

  ngOnInit(): void {
    this.seoService.setPageMeta({
      title: 'Marketing Blog & Growth Insights | Growth Marketing Agency',
      description:
        'Practical insights on digital marketing, Meta Ads, social media planning, short-form video, creative design, and business websites.',
      path: '/blog'
    });

    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => {
        const paramSlug = params.get('slug') ?? undefined;
        this.routeSlug.set(paramSlug);
      });

    void this.blogService.loadPosts();
  }

  setCategory(cat: string): void {
    this.activeCategory.set(cat);
  }

  onSearchInput(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    this.searchQuery.set(inputEl.value);
  }

  clearFilters(): void {
    this.activeCategory.set('All');
    this.searchQuery.set('');
  }

  retryLoad(): void {
    void this.blogService.loadPosts(true);
  }

  formatDate(rawDate: string): string {
    return formatPublishedDate(rawDate);
  }

  openArticle(post: BlogPost): void {
    this.slugNotFound.set(false);
    this.selectedArticle.set(post);
    this.seoService.setPageMeta({
      title: `${post.title} | Growth Marketing Agency`,
      description: post.seoDescription || post.excerpt,
      path: `/blog/${post.slug}`,
      type: 'article',
      imageUrl: post.imageUrl
    });
    this.seoService.setBlogPostingSchema(post);
    if (this.routeSlug() !== post.slug) {
      void this.router.navigate(['/blog', post.slug]).catch(() => {
        // Ignore if test router has no /blog/:slug route configured
      });
    }
  }

  closeArticle(): void {
    this.selectedArticle.set(null);
    this.slugNotFound.set(false);
    this.seoService.setPageMeta({
      title: 'Marketing Blog & Growth Insights | Growth Marketing Agency',
      description:
        'Practical insights on digital marketing, Meta Ads, social media planning, short-form video, creative design, and business websites.',
      path: '/blog'
    });
    if (this.routeSlug() || this.slug()) {
      void this.router.navigate(['/blog']).catch(() => {
        // Ignore if test router has no /blog route configured
      });
    }
  }
}
