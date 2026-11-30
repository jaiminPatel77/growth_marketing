import {
  Injectable,
  Inject,
  PLATFORM_ID,
  InjectionToken,
  inject,
  signal,
  computed,
  DestroyRef
} from '@angular/core';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { INTEGRATION_CONFIG } from '../config/integration.config';

const SITE_ORIGIN = 'https://growthmarketingservice.com';

export type AnalyticsConsentState = 'pending' | 'granted' | 'denied';

export interface AnalyticsRuntimeOverrides {
  hostname?: string;
  search?: string;
  isProduction?: boolean;
  isWebDriver?: boolean;
  isPrerender?: boolean;
  skipScriptLoad?: boolean;
}

export const ANALYTICS_RUNTIME_OVERRIDES = new InjectionToken<AnalyticsRuntimeOverrides>(
  'ANALYTICS_RUNTIME_OVERRIDES'
);

const CONSENT_STORAGE_KEY = 'gms_analytics_consent_v1';
const DEBUG_SESSION_STORAGE_KEY = 'gms_ga_debug_session_v1';
const GTAG_SCRIPT_SELECTOR = 'script[data-gms-ga4="true"], script[src*="googletagmanager.com/gtag/js"]';
const ALLOWED_PRODUCTION_HOSTS = new Set([
  'growthmarketingservice.com',
  'www.growthmarketingservice.com'
]);

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/**
 * Privacy-first Google Analytics 4 (GA4) integration service.
 *
 * Key guarantees:
 * - Honors Consent Mode v2 (`analytics_storage: 'denied'` by default until explicit acceptance).
 * - Never injects `gtag.js` or sets GA cookies before consent is granted.
 * - Blocks localhost, automated test runners, prerendering, and Vercel preview deployments
 *   from polluting production GA4 metrics (with explicit `?ga_debug=1` opt-in for QA verification).
 * - Disables initial automatic `send_page_view` and deduplicates SPA route views cleanly.
 * - Never forwards PII (names, phone numbers, emails, messages, or WhatsApp payloads).
 */
@Injectable({
  providedIn: 'root'
})
export class AnalyticsService {
  private readonly config = inject(INTEGRATION_CONFIG);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router, { optional: true });
  private readonly destroyRef = inject(DestroyRef);
  private readonly runtimeOverrides = inject(ANALYTICS_RUNTIME_OVERRIDES, { optional: true });
  private readonly isBrowser: boolean;

  private readonly _consentState = signal<AnalyticsConsentState>('pending');
  private readonly _isPreferencesOpen = signal<boolean>(false);
  private readonly _isGtagLoaded = signal<boolean>(false);

  readonly consentState = this._consentState.asReadonly();
  readonly isPreferencesOpen = this._isPreferencesOpen.asReadonly();
  readonly isGtagLoaded = this._isGtagLoaded.asReadonly();

  readonly isAnalyticsActive = computed<boolean>(
    () =>
      this._consentState() === 'granted' &&
      this.canTransmitAnalytics()
  );

  private initialized = false;
  private lastTrackedPath: string | null = null;
  private lastObservedPage: { path: string; title: string } | null = null;
  private fallbackRouteTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(@Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  /**
   * Initializes consent defaults, Angular route tracking, and delegated CTA link listeners.
   * Safe to call multiple times; executes initialization logic once per application lifecycle.
   */
  initialize(): void {
    if (this.initialized || !this.isBrowser || typeof window === 'undefined') {
      return;
    }
    this.initialized = true;

    const storedConsent = this.readStoredConsent();
    this._consentState.set(storedConsent);

    if (this.canInitializeConsentDefaults()) {
      this.ensureGtagStub();
      this.sendGtagCommand('consent', 'default', {
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
        analytics_storage: storedConsent === 'granted' ? 'granted' : 'denied',
        wait_for_update: 500
      });
    }

    if (storedConsent === 'granted' && this.canTransmitAnalytics()) {
      this.activateGtag();
    }

    this.subscribeToRouterEvents();
    this.attachDelegatedContactLinkListener();
  }

  /**
   * Grants analytics consent, updates Consent Mode v2, loads GA4 if eligible,
   * and records the current route's page view once.
   */
  acceptConsent(): void {
    this.initialize();
    this._consentState.set('granted');
    this._isPreferencesOpen.set(false);
    this.writeStoredConsent('granted');

    if (this.canTransmitAnalytics()) {
      this.ensureGtagStub();
      this.sendGtagCommand('consent', 'update', {
        analytics_storage: 'granted'
      });
      this.activateGtag();

      const pending = this.lastObservedPage ?? {
        path: this.getCurrentCleanPath(),
        title: this.document.title || 'Growth Marketing Agency'
      };
      this.lastTrackedPath = null;
      this.trackPageView(pending.path, pending.title);
    }
  }

  /**
   * Denies analytics consent, updates Consent Mode v2 to denied,
   * clears any existing `_ga` cookies, and closes preferences.
   */
  declineConsent(): void {
    this.initialize();
    this._consentState.set('denied');
    this._isPreferencesOpen.set(false);
    this.writeStoredConsent('denied');
    this.lastTrackedPath = null;

    if (this.canInitializeConsentDefaults()) {
      this.ensureGtagStub();
      this.sendGtagCommand('consent', 'update', {
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
        analytics_storage: 'denied'
      });
    }
    this.clearAnalyticsCookies();
  }

  /**
   * Re-opens the consent banner/preferences panel (e.g. from footer link).
   */
  openConsentPreferences(): void {
    this.initialize();
    this._isPreferencesOpen.set(true);
  }

  closeConsentPreferences(): void {
    this._isPreferencesOpen.set(false);
  }

  /**
   * Records a deduplicated SPA page view once page metadata (canonical path + title)
   * has been resolved for the active route.
   */
  trackPageView(routePath: string, pageTitle: string): void {
    if (!this.isBrowser) {
      return;
    }

    const cleanPath = normalizeAnalyticsPath(routePath);
    const cleanTitle = sanitizePlainLabel(pageTitle, 200) || this.document.title || 'Growth Marketing Agency';
    this.lastObservedPage = { path: cleanPath, title: cleanTitle };

    if (this.fallbackRouteTimer) {
      clearTimeout(this.fallbackRouteTimer);
      this.fallbackRouteTimer = null;
    }

    if (!this.initialized) {
      this.initialize();
    }

    if (this.lastTrackedPath === cleanPath) {
      return;
    }

    if (!this.isAnalyticsActive()) {
      return;
    }

    this.lastTrackedPath = cleanPath;
    this.sendGtagCommand('event', 'page_view', {
      page_path: cleanPath,
      page_title: cleanTitle,
      page_location: `${SITE_ORIGIN}${cleanPath}`,
      ...(this.isExplicitDebugMode() ? { debug_mode: true } : {})
    });
  }

  /**
   * Fires `generate_lead` strictly after backend confirmation of consultation form save.
   * Never sends name, phone number, email, business name, message text, or row IDs.
   */
  trackGenerateLead(serviceInterest?: string): void {
    const cleanService = sanitizePlainLabel(serviceInterest, 80) || 'not_specified';
    this.trackBusinessEvent('generate_lead', {
      event_category: 'engagement',
      lead_source: 'consultation_form',
      service_interest: cleanService,
      page_path: this.getCurrentCleanPath()
    });
  }

  /**
   * Fires `whatsapp_click` without forwarding phone numbers or pre-filled message text.
   */
  trackWhatsAppClick(placement: string = 'cta'): void {
    this.trackBusinessEvent('whatsapp_click', {
      event_category: 'engagement',
      link_placement: sanitizePlainLabel(placement, 60) || 'cta',
      page_path: this.getCurrentCleanPath()
    });
  }

  /**
   * Fires `phone_click` without forwarding dialled phone numbers.
   */
  trackPhoneClick(placement: string = 'cta'): void {
    this.trackBusinessEvent('phone_click', {
      event_category: 'engagement',
      link_placement: sanitizePlainLabel(placement, 60) || 'cta',
      page_path: this.getCurrentCleanPath()
    });
  }

  /**
   * Checks whether current build + browser host should transmit analytics hits.
   * Blocks localhost, prerenderers, automated test browsers, and Vercel previews
   * unless `?ga_debug=1` is explicitly supplied for manual QA debugging.
   */
  canTransmitAnalytics(): boolean {
    const measurementId = this.getMeasurementId();
    if (!measurementId || !this.isBrowser || typeof window === 'undefined') {
      return false;
    }

    if (this.isPrerenderEnvironment() || this.isAutomatedTestBrowser()) {
      return false;
    }

    const isProdHost = ALLOWED_PRODUCTION_HOSTS.has(this.getHostname());
    if (this.isProductionBuild() && isProdHost) {
      return true;
    }

    return this.isExplicitDebugMode();
  }

  private canInitializeConsentDefaults(): boolean {
    return (
      Boolean(this.getMeasurementId()) &&
      this.isBrowser &&
      typeof window !== 'undefined' &&
      !this.isPrerenderEnvironment()
    );
  }

  private getMeasurementId(): string {
    return String(this.config.gaMeasurementId ?? '').trim();
  }

  private isProductionBuild(): boolean {
    if (typeof this.runtimeOverrides?.isProduction === 'boolean') {
      return this.runtimeOverrides.isProduction;
    }
    return this.config.allowDevMockFallback === false;
  }

  private getHostname(): string {
    if (this.runtimeOverrides?.hostname !== undefined) {
      return this.runtimeOverrides.hostname.trim().toLowerCase();
    }
    return typeof window !== 'undefined' ? window.location.hostname.trim().toLowerCase() : '';
  }

  private isExplicitDebugMode(): boolean {
    const search =
      this.runtimeOverrides?.search ??
      (typeof window !== 'undefined' ? window.location.search : '');

    if (search) {
      const params = new URLSearchParams(search);
      const paramValue = params.get('ga_debug');
      if (paramValue === '1' || paramValue === 'true') {
        if (this.runtimeOverrides?.search === undefined) {
          this.writeSessionDebugFlag(true);
        }
        return true;
      }
      if (paramValue === '0' || paramValue === 'false') {
        if (this.runtimeOverrides?.search === undefined) {
          this.writeSessionDebugFlag(false);
        }
        return false;
      }
    }

    if (this.runtimeOverrides?.search !== undefined) {
      return false;
    }

    return this.readSessionDebugFlag();
  }

  private isPrerenderEnvironment(): boolean {
    if (typeof this.runtimeOverrides?.isPrerender === 'boolean') {
      return this.runtimeOverrides.isPrerender;
    }
    return (
      typeof window !== 'undefined' &&
      (window as unknown as Record<string, unknown>)['__GMS_PRERENDER__'] === true
    );
  }

  private isAutomatedTestBrowser(): boolean {
    if (typeof this.runtimeOverrides?.isWebDriver === 'boolean') {
      return this.runtimeOverrides.isWebDriver;
    }
    return (
      typeof navigator !== 'undefined' &&
      navigator.webdriver === true
    );
  }

  private activateGtag(): void {
    const measurementId = this.getMeasurementId();
    if (!measurementId) {
      return;
    }

    this.ensureGtagStub();

    if (!this._isGtagLoaded()) {
      const debugMode = this.isExplicitDebugMode();
      this.injectGtagScriptIfMissing(measurementId);
      this.sendGtagCommand('js', new Date());
      if (debugMode) {
        this.sendGtagCommand('set', { debug_mode: true });
      }
      this.sendGtagCommand('config', measurementId, {
        send_page_view: false,
        anonymize_ip: true,
        ...(debugMode
          ? { debug_mode: true, traffic_type: 'internal' }
          : {})
      });
      this._isGtagLoaded.set(true);
    }
  }

  private ensureGtagStub(): void {
    if (typeof window === 'undefined') {
      return;
    }
    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== 'function') {
      window.gtag = function gtagProxy(): void {
        // Google gtag requires pushing the `arguments` object (not a rest array) into dataLayer.
        // eslint-disable-next-line prefer-rest-params
        window.dataLayer?.push(arguments);
      };
    }
  }

  private injectGtagScriptIfMissing(measurementId: string): void {
    if (this.runtimeOverrides?.skipScriptLoad) {
      return;
    }
    if (this.document.querySelector(GTAG_SCRIPT_SELECTOR)) {
      return;
    }
    const script = this.document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    script.setAttribute('data-gms-ga4', 'true');
    this.document.head.appendChild(script);
  }

  private sendGtagCommand(...args: unknown[]): void {
    if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
      window.gtag(...args);
    }
  }

  private trackBusinessEvent(eventName: string, params: Record<string, string>): void {
    if (!this.isBrowser) {
      return;
    }
    if (!this.initialized) {
      this.initialize();
    }
    if (!this.isAnalyticsActive()) {
      return;
    }
    this.sendGtagCommand('event', eventName, {
      ...params,
      ...(this.isExplicitDebugMode() ? { debug_mode: true } : {})
    });
  }

  private subscribeToRouterEvents(): void {
    if (!this.router) {
      return;
    }

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(event => {
        const cleanPath = normalizeAnalyticsPath(event.urlAfterRedirects || event.url);
        if (cleanPath === this.lastTrackedPath) {
          return;
        }
        // Delay fallback slightly so SeoService.setPageMeta updates document.title first.
        if (this.fallbackRouteTimer) {
          clearTimeout(this.fallbackRouteTimer);
        }
        this.fallbackRouteTimer = setTimeout(() => {
          this.fallbackRouteTimer = null;
          if (cleanPath.startsWith('/blog/') && this.document.title.startsWith('Article |')) {
            return;
          }
          if (this.lastTrackedPath !== cleanPath) {
            this.trackPageView(cleanPath, this.document.title || 'Growth Marketing Agency');
          }
        }, 250);
      });
  }

  private attachDelegatedContactLinkListener(): void {
    const onDocumentClick = (event: MouseEvent): void => {
      const target = event.target as HTMLElement | null;
      const triggerEl = target?.closest?.('a, button, [data-ga-event]') as HTMLElement | null;
      if (!triggerEl || triggerEl.getAttribute('data-ga-manual') === 'true') {
        return;
      }

      const explicitEvent = triggerEl.getAttribute('data-ga-event')?.trim();
      const placement =
        triggerEl.getAttribute('data-ga-placement')?.trim() ||
        this.inferPlacement(triggerEl);

      if (explicitEvent === 'whatsapp_click') {
        this.trackWhatsAppClick(placement);
        return;
      }
      if (explicitEvent === 'phone_click') {
        this.trackPhoneClick(placement);
        return;
      }

      const href = (triggerEl.getAttribute('href') || '').trim().toLowerCase();
      if (!href) {
        return;
      }

      if (href.startsWith('tel:')) {
        this.trackPhoneClick(placement);
      } else if (
        href.includes('wa.me/') ||
        href.includes('api.whatsapp.com') ||
        href.startsWith('whatsapp://')
      ) {
        this.trackWhatsAppClick(placement);
      }
    };

    this.document.addEventListener('click', onDocumentClick, { capture: true, passive: true });
    this.destroyRef.onDestroy(() => {
      this.document.removeEventListener('click', onDocumentClick, { capture: true });
      if (this.fallbackRouteTimer) {
        clearTimeout(this.fallbackRouteTimer);
      }
    });
  }

  private inferPlacement(el: HTMLElement): string {
    if (el.closest('header')) return 'header';
    if (el.closest('footer')) return 'footer';
    if (el.closest('#contact')) return 'contact_section';
    return 'page';
  }

  private getCurrentCleanPath(): string {
    if (this.router?.url) {
      return normalizeAnalyticsPath(this.router.url);
    }
    if (typeof window !== 'undefined') {
      return normalizeAnalyticsPath(window.location.pathname);
    }
    return '/';
  }

  private readStoredConsent(): AnalyticsConsentState {
    if (!this.isBrowser || typeof localStorage === 'undefined') {
      return 'pending';
    }
    try {
      const val = localStorage.getItem(CONSENT_STORAGE_KEY);
      return val === 'granted' || val === 'denied' ? val : 'pending';
    } catch {
      return 'pending';
    }
  }

  private writeStoredConsent(state: AnalyticsConsentState): void {
    if (!this.isBrowser || typeof localStorage === 'undefined') {
      return;
    }
    try {
      localStorage.setItem(CONSENT_STORAGE_KEY, state);
    } catch {
      // Ignore storage quota or private browsing errors.
    }
  }

  private readSessionDebugFlag(): boolean {
    if (!this.isBrowser || typeof sessionStorage === 'undefined') {
      return false;
    }
    try {
      return sessionStorage.getItem(DEBUG_SESSION_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  private writeSessionDebugFlag(enabled: boolean): void {
    if (!this.isBrowser || typeof sessionStorage === 'undefined') {
      return;
    }
    try {
      if (enabled) {
        sessionStorage.setItem(DEBUG_SESSION_STORAGE_KEY, '1');
      } else {
        sessionStorage.removeItem(DEBUG_SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors in restricted browsing modes.
    }
  }

  private clearAnalyticsCookies(): void {
    if (!this.isBrowser || !this.document) {
      return;
    }
    try {
      const cookies = (this.document.cookie || '').split(';');
      const hostname = this.getHostname();
      for (const raw of cookies) {
        const name = raw.split('=')[0]?.trim();
        if (name && (name === '_ga' || name.startsWith('_ga_') || name === '_gid')) {
          this.document.cookie = `${name}=; Max-Age=0; path=/`;
          if (hostname) {
            this.document.cookie = `${name}=; Max-Age=0; path=/; domain=.${hostname.replace(/^www\./, '')}`;
          }
        }
      }
    } catch {
      // Ignore cookie deletion errors in restricted environments.
    }
  }
}

export function normalizeAnalyticsPath(rawUrl: string): string {
  const withoutHash = String(rawUrl || '/').split('#')[0];
  const withoutQuery = withoutHash.split('?')[0].trim();
  if (!withoutQuery || withoutQuery === '/' || withoutQuery === '/index.html') {
    return '/';
  }
  const withLeading = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
  return withLeading.replace(/\/+$/, '') || '/';
}

function sanitizePlainLabel(rawValue: unknown, maxLength: number): string {
  const cleaned = String(rawValue ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) {
    return '';
  }
  return cleaned.slice(0, maxLength);
}
