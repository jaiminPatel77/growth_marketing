import { TestBed } from '@angular/core/testing';
import { DOCUMENT } from '@angular/common';
import {
  AnalyticsService,
  ANALYTICS_RUNTIME_OVERRIDES,
  AnalyticsRuntimeOverrides,
  normalizeAnalyticsPath
} from './analytics.service';
import { INTEGRATION_CONFIG } from '../config/integration.config';

describe('AnalyticsService', () => {
  let service: AnalyticsService;
  let doc: Document;
  let calls: unknown[][];

  function setup(overrides: AnalyticsRuntimeOverrides = {}, measurementId = 'G-QVQ60V6G6L'): void {
    localStorage.clear();
    sessionStorage.clear();
    calls = [];
    const win = window as unknown as {
      dataLayer?: unknown[];
      gtag?: (...args: unknown[]) => void;
    };
    win.dataLayer = [];
    win.gtag = (...args: unknown[]) => {
      calls.push(args);
    };

    TestBed.configureTestingModule({
      providers: [
        AnalyticsService,
        {
          provide: INTEGRATION_CONFIG,
          useValue: {
            appsScriptDeploymentUrl: '',
            blogCacheTtlMs: 300000,
            bridgeInitTimeoutMs: 5000,
            bridgeRequestTimeoutMs: 5000,
            allowDevMockFallback: false,
            gaMeasurementId: measurementId
          }
        },
        {
          provide: ANALYTICS_RUNTIME_OVERRIDES,
          useValue: {
            skipScriptLoad: true,
            ...overrides
          }
        }
      ]
    });

    service = TestBed.inject(AnalyticsService);
    doc = TestBed.inject(DOCUMENT);
  }

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
    sessionStorage.clear();
    const win = window as unknown as { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };
    delete win.dataLayer;
    delete win.gtag;
  });

  it('normalizes routes cleanly by stripping query and hash fragments', () => {
    expect(normalizeAnalyticsPath('/')).toBe('/');
    expect(normalizeAnalyticsPath('/#contact')).toBe('/');
    expect(normalizeAnalyticsPath('/blog/my-post/?utm_source=test#top')).toBe('/blog/my-post');
    expect(normalizeAnalyticsPath('/services/')).toBe('/services');
  });

  it('blocks tracking on localhost, preview deployments, prerenderers, and automated test browsers', () => {
    setup({ hostname: 'localhost', isProduction: true, isWebDriver: false, isPrerender: false });
    service.acceptConsent();
    service.trackPageView('/', 'Home');
    expect(service.isAnalyticsActive()).toBe(false);
    expect(calls.some(c => c[0] === 'event')).toBe(false);

    TestBed.resetTestingModule();
    setup({
      hostname: 'growth-marketing-git-preview.vercel.app',
      isProduction: true,
      isWebDriver: false,
      isPrerender: false
    });
    service.acceptConsent();
    service.trackPageView('/services', 'Services');
    expect(service.isAnalyticsActive()).toBe(false);
    expect(calls.some(c => c[0] === 'event')).toBe(false);

    TestBed.resetTestingModule();
    setup({
      hostname: 'growthmarketingservice.com',
      isProduction: true,
      isWebDriver: true,
      isPrerender: false
    });
    service.acceptConsent();
    expect(service.isAnalyticsActive()).toBe(false);

    TestBed.resetTestingModule();
    setup({
      hostname: 'growthmarketingservice.com',
      isProduction: true,
      isWebDriver: false,
      isPrerender: true
    });
    service.acceptConsent();
    expect(service.isAnalyticsActive()).toBe(false);
  });

  it('enforces consent defaults before activation and disables duplicate send_page_view', () => {
    setup({
      hostname: 'growthmarketingservice.com',
      isProduction: true,
      isWebDriver: false,
      isPrerender: false
    });

    service.initialize();
    expect(service.consentState()).toBe('pending');
    expect(service.isAnalyticsActive()).toBe(false);
    expect(calls[0]).toEqual([
      'consent',
      'default',
      expect.objectContaining({ analytics_storage: 'denied' })
    ]);

    // Before consent, page views and lead events are not dispatched
    service.trackPageView('/about', 'About Us | Growth Marketing Agency');
    service.trackGenerateLead('Meta Ads');
    expect(calls.some(c => c[0] === 'event')).toBe(false);

    // Granting consent updates Consent Mode, configures GA4 with send_page_view: false, and flushes /about once
    service.acceptConsent();
    expect(service.isAnalyticsActive()).toBe(true);
    expect(calls.some(c => c[0] === 'consent' && c[1] === 'update')).toBe(true);
    expect(
      calls.some(
        c =>
          c[0] === 'config' &&
          c[1] === 'G-QVQ60V6G6L' &&
          (c[2] as Record<string, unknown>)['send_page_view'] === false
      )
    ).toBe(true);

    const pageViewsAfterAccept = calls.filter(c => c[0] === 'event' && c[1] === 'page_view');
    expect(pageViewsAfterAccept.length).toBe(1);
    expect(pageViewsAfterAccept[0][2]).toEqual({
      page_path: '/about',
      page_title: 'About Us | Growth Marketing Agency',
      page_location: 'https://growthmarketingservice.com/about'
    });

    // Repeated call or hash fragment on same route must not fire duplicate page_view
    service.trackPageView('/about#top', 'About Us | Growth Marketing Agency');
    expect(calls.filter(c => c[0] === 'event' && c[1] === 'page_view').length).toBe(1);

    // Navigating to a blog article tracks /blog/:slug cleanly
    service.trackPageView('/blog/seo-guide', 'SEO Guide | Growth Marketing Agency');
    const allPageViews = calls.filter(c => c[0] === 'event' && c[1] === 'page_view');
    expect(allPageViews.length).toBe(2);
    expect((allPageViews[1][2] as Record<string, unknown>)['page_path']).toBe('/blog/seo-guide');
  });

  it('tracks generate_lead, whatsapp_click, and phone_click with zero PII and avoids double-firing', () => {
    setup({
      hostname: 'growthmarketingservice.com',
      isProduction: true,
      isWebDriver: false,
      isPrerender: false
    });
    service.acceptConsent();
    calls.length = 0;

    service.trackGenerateLead('Company Website Development');
    const leadCall = calls.find(c => c[0] === 'event' && c[1] === 'generate_lead');
    expect(leadCall).toBeTruthy();
    expect(leadCall?.[2]).toEqual({
      event_category: 'engagement',
      lead_source: 'consultation_form',
      service_interest: 'Company Website Development',
      page_path: '/'
    });

    const waLink = doc.createElement('a');
    waLink.href = 'https://wa.me/919876543210?text=Hello+PII';
    waLink.setAttribute('data-ga-placement', 'footer');
    doc.body.appendChild(waLink);
    waLink.click();

    const waEvent = calls.find(c => c[0] === 'event' && c[1] === 'whatsapp_click');
    expect(waEvent).toBeTruthy();
    expect(JSON.stringify(waEvent)).not.toContain('919876543210');
    expect(JSON.stringify(waEvent)).not.toContain('Hello');
    expect(waEvent?.[2]).toEqual({
      event_category: 'engagement',
      link_placement: 'footer',
      page_path: '/'
    });

    const telLink = doc.createElement('a');
    telLink.href = 'tel:+919876543210';
    doc.body.appendChild(telLink);
    telLink.click();

    const phoneEvent = calls.find(c => c[0] === 'event' && c[1] === 'phone_click');
    expect(phoneEvent).toBeTruthy();
    expect(JSON.stringify(phoneEvent)).not.toContain('9876543210');

    waLink.remove();
    telLink.remove();
  });

  it('stops sending events after user declines consent', () => {
    setup({
      hostname: 'growthmarketingservice.com',
      isProduction: true,
      isWebDriver: false,
      isPrerender: false
    });
    service.acceptConsent();
    service.declineConsent();
    expect(service.consentState()).toBe('denied');
    expect(service.isAnalyticsActive()).toBe(false);

    calls.length = 0;
    service.trackPageView('/services', 'Services');
    service.trackGenerateLead('Meta Ads');
    expect(calls.filter(c => c[0] === 'event').length).toBe(0);
  });

  it('attaches debug_mode: true on Preview QA page_view/events and persists session debug mode cleanly', () => {
    setup({
      hostname: 'growth-marketing-git-ga4-analytics-review.vercel.app',
      search: '?ga_debug=1',
      isProduction: true,
      isWebDriver: false,
      isPrerender: false
    });

    service.acceptConsent();
    expect(service.isAnalyticsActive()).toBe(true);
    expect(calls.some(c => c[0] === 'set' && (c[1] as Record<string, unknown>)['debug_mode'] === true)).toBe(true);

    service.trackPageView('/services', 'Digital Marketing & Website Services | Growth Marketing Agency');
    const pvCall = calls.find(
      c => c[0] === 'event' && c[1] === 'page_view' && (c[2] as Record<string, unknown>)['page_path'] === '/services'
    );
    expect(pvCall).toBeTruthy();
    expect(pvCall?.[2]).toEqual({
      page_path: '/services',
      page_title: 'Digital Marketing & Website Services | Growth Marketing Agency',
      page_location: 'https://growthmarketingservice.com/services',
      debug_mode: true
    });

    service.trackGenerateLead('Meta Ads');
    const leadCall = calls.find(c => c[0] === 'event' && c[1] === 'generate_lead');
    expect((leadCall?.[2] as Record<string, unknown>)['debug_mode']).toBe(true);

    // Simulate navigating in the same browser tab after ?ga_debug=1 started the QA session
    TestBed.resetTestingModule();
    setup({
      hostname: 'growth-marketing-git-ga4-analytics-review.vercel.app',
      isProduction: true,
      isWebDriver: false,
      isPrerender: false
    });
    sessionStorage.setItem('gms_ga_debug_session_v1', '1');
    service.acceptConsent();
    service.trackPageView('/blog/why-every-business-needs-professional-company-website-2026', 'Website Strategy');
    const blogPv = calls.find(
      c =>
        c[0] === 'event' &&
        c[1] === 'page_view' &&
        (c[2] as Record<string, unknown>)['page_path'] === '/blog/why-every-business-needs-professional-company-website-2026'
    );
    expect(blogPv).toBeTruthy();
    expect((blogPv?.[2] as Record<string, unknown>)['debug_mode']).toBe(true);
  });
});

