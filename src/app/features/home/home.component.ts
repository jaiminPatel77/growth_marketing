import {
  Component,
  OnInit,
  OnDestroy,
  Inject,
  PLATFORM_ID,
  ElementRef,
  ChangeDetectorRef,
  inject,
  signal,
  computed,
  ChangeDetectionStrategy
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { WaveCanvasComponent } from '../../shared/components/wave-canvas/wave-canvas.component';
import { ArticleDialogComponent } from '../../shared/components/article-dialog/article-dialog.component';
import { BlogCoverComponent } from '../../shared/components/blog-cover/blog-cover.component';
import { GlassTiltDirective } from '../../shared/directives/glass-tilt.directive';
import { BlogService } from '../../core/services/blog.service';
import { EnquiryService } from '../../core/services/enquiry.service';
import { ToastService } from '../../core/services/toast.service';
import { SeoService } from '../../core/services/seo.service';
import { AnalyticsService } from '../../core/services/analytics.service';
import { BlogPost } from '../../core/models/blog.model';
import {
  ALLOWED_ENQUIRY_SERVICES,
  indianMobileValidator,
  optionalEmailValidator,
  trimmedRequiredValidator
} from '../../core/models/enquiry.model';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    RouterLink,
    ReactiveFormsModule,
    WaveCanvasComponent,
    ArticleDialogComponent,
    BlogCoverComponent,
    GlassTiltDirective
  ],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HomeComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly blogService = inject(BlogService);
  private readonly enquiryService = inject(EnquiryService);
  private readonly toastService = inject(ToastService);
  private readonly seoService = inject(SeoService);
  private readonly analyticsService = inject(AnalyticsService);
  private readonly elementRef = inject(ElementRef);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly isBrowser: boolean;

  readonly serviceOptions = ALLOWED_ENQUIRY_SERVICES;
  readonly featuredPosts = computed<BlogPost[]>(() => this.blogService.getFeaturedPosts(3));
  readonly blogLoadState = this.blogService.loadState;
  readonly blogDataSource = this.blogService.dataSource;
  readonly blogErrorMessage = this.blogService.errorMessage;

  readonly selectedArticle = signal<BlogPost | null>(null);
  readonly isSubmitting = signal<boolean>(false);
  readonly submitStatus = signal<'idle' | 'success' | 'error'>('idle');
  readonly submitFeedback = signal<string>('');
  readonly submittedEnquiryId = signal<string>('');

  readonly inquiryForm: FormGroup = this.fb.group({
    name: ['', [trimmedRequiredValidator(), Validators.maxLength(100)]],
    phone: ['', [trimmedRequiredValidator(), indianMobileValidator()]],
    email: ['', [optionalEmailValidator(), Validators.maxLength(150)]],
    business: ['', [Validators.maxLength(100)]],
    service: [''],
    message: ['', [Validators.maxLength(1000)]],
    website: ['']
  });

  private intersectionObserver?: IntersectionObserver;

  constructor(@Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  ngOnInit(): void {
    this.seoService.setPageMeta({
      title: 'Growth Marketing Agency | Digital Marketing, Meta Ads & Website Development',
      description:
        'Strategy-led digital marketing, Meta Ads, social media marketing, short-form reels, creative design, and company website development for growing businesses.',
      path: '/'
    });

    void this.blogService.loadPosts();

    if (this.isBrowser) {
      this.setupScrollReveal();
    }
  }

  openArticle(post: BlogPost): void {
    this.selectedArticle.set(post);
  }

  closeArticle(): void {
    this.selectedArticle.set(null);
  }

  retryLoadBlogs(): void {
    void this.blogService.loadPosts(true);
  }

  hasFieldError(controlName: string): boolean {
    const control = this.inquiryForm.get(controlName);
    return Boolean(control && control.invalid && (control.touched || control.dirty));
  }

  getFieldError(controlName: string): string {
    const control = this.inquiryForm.get(controlName);
    if (!control || !control.invalid) {
      return '';
    }
    if (controlName === 'name') {
      if (control.hasError('required')) {
        return 'Please enter your name.';
      }
      if (control.hasError('maxlength')) {
        return 'Name must be 100 characters or fewer.';
      }
    }
    if (controlName === 'phone') {
      if (control.hasError('required')) {
        return 'Please enter your phone number.';
      }
      if (control.hasError('invalidIndianPhone')) {
        return 'Please enter a valid 10-digit Indian mobile number (with optional +91).';
      }
    }
    if (controlName === 'email') {
      if (control.hasError('email')) {
        return 'Please enter a valid email address, or leave this field blank.';
      }
      if (control.hasError('maxlength')) {
        return 'Email must be 150 characters or fewer.';
      }
    }
    if (controlName === 'business' && control.hasError('maxlength')) {
      return 'Business name must be 100 characters or fewer.';
    }
    if (controlName === 'message' && control.hasError('maxlength')) {
      return 'Message must be 1,000 characters or fewer.';
    }
    return 'Please check this field.';
  }

  async submitEnquiry(): Promise<void> {
    if (this.isSubmitting()) {
      return;
    }

    this.submitStatus.set('idle');
    this.submitFeedback.set('');
    this.submittedEnquiryId.set('');

    if (this.inquiryForm.invalid) {
      this.inquiryForm.markAllAsTouched();
      this.cdr.markForCheck();
      this.toastService.show('Please check the required enquiry fields.');
      return;
    }

    const raw = this.inquiryForm.value;
    const trimmedName = String(raw.name ?? '').trim();
    if (trimmedName.length < 2) {
      this.inquiryForm.get('name')?.setErrors({ minlength: true });
      this.inquiryForm.get('name')?.markAsTouched();
      this.submitStatus.set('error');
      this.submitFeedback.set('Please enter at least 2 characters for your name.');
      this.cdr.markForCheck();
      return;
    }

    this.isSubmitting.set(true);
    this.cdr.markForCheck();

    try {
      const result = await this.enquiryService.submitEnquiry({
        name: trimmedName,
        phone: String(raw.phone ?? '').trim(),
        email: String(raw.email ?? '').trim(),
        business: String(raw.business ?? '').trim(),
        service: String(raw.service ?? '').trim(),
        message: String(raw.message ?? '').trim(),
        honeypot: String(raw.website ?? '').trim()
      });

      if (result.ok) {
        const selectedService = String(raw.service ?? '').trim();
        this.submitStatus.set('success');
        this.submittedEnquiryId.set(result.enquiryId ?? '');
        this.submitFeedback.set(result.message);
        this.inquiryForm.reset({
          name: '',
          phone: '',
          email: '',
          business: '',
          service: '',
          message: '',
          website: ''
        });
        this.analyticsService.trackGenerateLead(selectedService);
        this.toastService.show(result.message);
      } else {
        this.submitStatus.set('error');
        this.submitFeedback.set(result.message);
        this.toastService.show(result.message);
      }
    } catch {
      const fallbackError =
        'Unable to submit your enquiry right now. Please check your connection and try again.';
      this.submitStatus.set('error');
      this.submitFeedback.set(fallbackError);
      this.toastService.show(fallbackError);
    } finally {
      this.isSubmitting.set(false);
      this.cdr.markForCheck();
    }
  }

  private setupScrollReveal(): void {
    if ((window as unknown as Record<string, unknown>)['__GMS_PRERENDER__'] === true) return;
    if (!('IntersectionObserver' in window)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    document.body.classList.add('js-ready');
    this.intersectionObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-view');
          this.intersectionObserver?.unobserve(entry.target);
        }
      });
    }, {
      threshold: 0.08,
      rootMargin: '0px 0px -24px 0px'
    });

    const elements = this.elementRef.nativeElement.querySelectorAll('.reveal');
    elements.forEach((el: Element) => this.intersectionObserver?.observe(el));
  }

  ngOnDestroy(): void {
    if (this.intersectionObserver) {
      this.intersectionObserver.disconnect();
    }
  }
}
