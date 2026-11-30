import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HomeComponent } from './home.component';
import { EnquiryService } from '../../core/services/enquiry.service';
import { BlogService } from '../../core/services/blog.service';
import { AnalyticsService } from '../../core/services/analytics.service';
import { signal } from '@angular/core';

describe('HomeComponent', () => {
  let enquirySpy: {
    submitEnquiry: ReturnType<typeof vi.fn>;
    isBackendConfigured: ReturnType<typeof vi.fn>;
  };
  let analyticsSpy: {
    trackPageView: ReturnType<typeof vi.fn>;
    trackGenerateLead: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    enquirySpy = {
      submitEnquiry: vi.fn(),
      isBackendConfigured: vi.fn(() => true)
    };
    analyticsSpy = {
      trackPageView: vi.fn(),
      trackGenerateLead: vi.fn()
    };

    const mockBlogService = {
      posts: signal([]),
      loadState: signal('loaded'),
      dataSource: signal('dev-fallback'),
      errorMessage: signal(null),
      loadPosts: vi.fn(async () => []),
      getFeaturedPosts: vi.fn(() => [
        {
          id: 'p1',
          slug: 'p1',
          title: 'Featured 1',
          excerpt: 'Excerpt 1',
          content: 'Body',
          category: 'Marketing',
          imageUrl: '',
          imageAlt: '',
          author: 'Team',
          publishedAt: '2026-11-29',
          status: 'Published' as const,
          featured: true,
          seoDescription: 'Excerpt 1',
          color: 'orange' as const,
          icon: 'target'
        }
      ])
    };

    await TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [
        provideRouter([]),
        { provide: EnquiryService, useValue: enquirySpy },
        { provide: BlogService, useValue: mockBlogService },
        { provide: AnalyticsService, useValue: analyticsSpy }
      ]
    }).compileComponents();
  });

  it('should create home component and load featured posts', () => {
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance).toBeTruthy();
    expect(fixture.componentInstance.featuredPosts().length).toBe(1);
  }, 15000);

  it('requires only name and valid Indian mobile number, allowing optional fields to stay blank', () => {
    const fixture = TestBed.createComponent(HomeComponent);
    const comp = fixture.componentInstance;

    expect(comp.inquiryForm.valid).toBe(false);

    comp.inquiryForm.patchValue({
      name: 'Vrund Sharma',
      phone: '+91 98765 43210'
    });
    expect(comp.inquiryForm.valid).toBe(true);

    // Optional email validated only when non-empty
    comp.inquiryForm.patchValue({ email: 'invalid-email' });
    expect(comp.inquiryForm.valid).toBe(false);

    comp.inquiryForm.patchValue({ email: 'vrund@example.com' });
    expect(comp.inquiryForm.valid).toBe(true);
  }, 15000);

  it('resets form and displays confirmation only after server-confirmed save', async () => {
    enquirySpy.submitEnquiry.mockResolvedValue({
      ok: true,
      enquiryId: 'GMS-20261129-XYZ789',
      message: 'Thank you! Your enquiry has been saved.'
    });

    const fixture = TestBed.createComponent(HomeComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();

    comp.inquiryForm.patchValue({
      name: 'Vrund Sharma',
      phone: '9876543210',
      service: 'Meta Ads'
    });

    await comp.submitEnquiry();

    expect(comp.submitStatus()).toBe('success');
    expect(comp.submittedEnquiryId()).toBe('GMS-20261129-XYZ789');
    expect(comp.inquiryForm.value.name).toBe('');
    expect(comp.inquiryForm.value.phone).toBe('');
    expect(comp.inquiryForm.value.service).toBe('');
    expect(analyticsSpy.trackGenerateLead).toHaveBeenCalledTimes(1);
    expect(analyticsSpy.trackGenerateLead).toHaveBeenCalledWith('Meta Ads');
  }, 15000);

  it('keeps entered values and shows error when submission fails', async () => {
    enquirySpy.submitEnquiry.mockResolvedValue({
      ok: false,
      code: 'NETWORK_ERROR',
      message: 'Could not reach Google Sheets.'
    });

    const fixture = TestBed.createComponent(HomeComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();

    comp.inquiryForm.patchValue({
      name: 'Vrund Sharma',
      phone: '9876543210',
      message: 'Keep this message'
    });

    await comp.submitEnquiry();

    expect(comp.submitStatus()).toBe('error');
    expect(comp.submitFeedback()).toContain('Could not reach Google Sheets');
    expect(comp.inquiryForm.value.name).toBe('Vrund Sharma');
    expect(comp.inquiryForm.value.message).toBe('Keep this message');
    expect(analyticsSpy.trackGenerateLead).not.toHaveBeenCalled();
  }, 15000);
});
