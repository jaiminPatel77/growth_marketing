import { TestBed } from '@angular/core/testing';
import { ConsentBannerComponent } from './consent-banner.component';
import {
  AnalyticsService,
  ANALYTICS_RUNTIME_OVERRIDES
} from '../../../core/services/analytics.service';
import { WelcomeIntroService } from '../../../core/services/welcome-intro.service';
import { INTEGRATION_CONFIG } from '../../../core/config/integration.config';

describe('ConsentBannerComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [ConsentBannerComponent],
      providers: [
        {
          provide: INTEGRATION_CONFIG,
          useValue: {
            appsScriptDeploymentUrl: '',
            blogCacheTtlMs: 300000,
            bridgeInitTimeoutMs: 5000,
            bridgeRequestTimeoutMs: 5000,
            allowDevMockFallback: false,
            gaMeasurementId: 'G-QVQ60V6G6L'
          }
        },
        {
          provide: ANALYTICS_RUNTIME_OVERRIDES,
          useValue: {
            hostname: 'growthmarketingservice.com',
            isProduction: true,
            isWebDriver: false,
            isPrerender: false,
            skipScriptLoad: true
          }
        }
      ]
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
  });

  it('stays hidden until welcome intro has played, then shows and persists accept/decline choices', () => {
    const welcome = TestBed.inject(WelcomeIntroService);
    const analytics = TestBed.inject(AnalyticsService);
    const fixture = TestBed.createComponent(ConsentBannerComponent);

    welcome.reset();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.consent-banner')).toBeNull();

    welcome.markPlayed();
    fixture.detectChanges();
    const bannerEl = fixture.nativeElement.querySelector('.consent-banner') as HTMLElement;
    expect(bannerEl).toBeTruthy();

    const acceptBtn = bannerEl.querySelector('.consent-btn-accept') as HTMLButtonElement;
    acceptBtn.click();
    fixture.detectChanges();

    expect(analytics.consentState()).toBe('granted');
    expect(fixture.nativeElement.querySelector('.consent-banner')).toBeNull();

    analytics.openConsentPreferences();
    fixture.detectChanges();
    const reopenedBanner = fixture.nativeElement.querySelector('.consent-banner') as HTMLElement;
    expect(reopenedBanner).toBeTruthy();

    const declineBtn = reopenedBanner.querySelector('.consent-btn-decline') as HTMLButtonElement;
    declineBtn.click();
    fixture.detectChanges();

    expect(analytics.consentState()).toBe('denied');
    expect(analytics.isAnalyticsActive()).toBe(false);
    expect(fixture.nativeElement.querySelector('.consent-banner')).toBeNull();
  });
});

