import {
  Component,
  Inject,
  PLATFORM_ID,
  inject,
  computed,
  ChangeDetectionStrategy
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { AnalyticsService } from '../../../core/services/analytics.service';
import { WelcomeIntroService } from '../../../core/services/welcome-intro.service';
import { INTEGRATION_CONFIG } from '../../../core/config/integration.config';

@Component({
  selector: 'app-consent-banner',
  standalone: true,
  template: `
    @if (isVisible()) {
      <aside
        class="consent-banner"
        role="region"
        aria-label="Analytics consent preferences"
      >
        <div class="consent-card">
          <div class="consent-copy">
            <p class="consent-title">Analytics Preferences</p>
            <p class="consent-text">
              We use privacy-conscious Google Analytics only with your consent to understand page visits
              and consultation enquiries. No form contact details are shared.
            </p>
          </div>
          <div class="consent-actions">
            <button
              type="button"
              class="consent-btn consent-btn-decline"
              (click)="decline()"
            >
              Decline
            </button>
            <button
              type="button"
              class="consent-btn consent-btn-accept"
              (click)="accept()"
            >
              Accept Analytics
            </button>
          </div>
        </div>
      </aside>
    }
  `,
  styles: [`
    .consent-banner {
      position: fixed;
      right: 20px;
      bottom: 20px;
      left: 20px;
      z-index: 950;
      display: flex;
      justify-content: center;
      pointer-events: none;
    }

    .consent-card {
      pointer-events: auto;
      width: 100%;
      max-width: 780px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 20px;
      padding: 16px 20px;
      background: rgba(6, 43, 56, 0.96);
      color: #f1f6f8;
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 16px;
      box-shadow: 0 18px 44px rgba(6, 31, 41, 0.28);
      backdrop-filter: blur(12px);
    }

    .consent-copy {
      min-width: 0;
    }

    .consent-title {
      margin: 0 0 4px;
      font-size: 13.5px;
      font-weight: 700;
      color: #ffffff;
    }

    .consent-text {
      margin: 0;
      font-size: 12.5px;
      line-height: 1.5;
      color: #c7d6dc;
    }

    .consent-actions {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-shrink: 0;
    }

    .consent-btn {
      border-radius: 999px;
      padding: 9px 16px;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
      transition: transform 0.16s ease, background 0.16s ease, border-color 0.16s ease;
      white-space: nowrap;
    }

    .consent-btn:focus-visible {
      outline: 2px solid #ff9d44;
      outline-offset: 2px;
    }

    .consent-btn-decline {
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.24);
      color: #e4eef2;
    }

    .consent-btn-decline:hover {
      background: rgba(255, 255, 255, 0.15);
    }

    .consent-btn-accept {
      background: linear-gradient(135deg, #ff8a24, #e86812);
      border: 1px solid transparent;
      color: #ffffff;
    }

    .consent-btn-accept:hover {
      transform: translateY(-1px);
    }

    @media (max-width: 680px) {
      .consent-banner {
        right: 12px;
        bottom: 12px;
        left: 12px;
      }

      .consent-card {
        flex-direction: column;
        align-items: stretch;
        padding: 14px 16px;
        gap: 14px;
      }

      .consent-actions {
        justify-content: flex-end;
      }
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ConsentBannerComponent {
  private readonly analytics = inject(AnalyticsService);
  private readonly welcomeIntro = inject(WelcomeIntroService);
  private readonly config = inject(INTEGRATION_CONFIG);
  private readonly isBrowser: boolean;

  constructor(@Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  readonly isVisible = computed<boolean>(() => {
    if (!this.isBrowser || typeof window === 'undefined') {
      return false;
    }
    if ((window as unknown as Record<string, unknown>)['__GMS_PRERENDER__'] === true) {
      return false;
    }
    if (this.analytics.isPreferencesOpen()) {
      return true;
    }
    const hasGaId = Boolean(String(this.config.gaMeasurementId ?? '').trim());
    return (
      hasGaId &&
      this.welcomeIntro.hasPlayed() &&
      this.analytics.consentState() === 'pending'
    );
  });

  accept(): void {
    this.analytics.acceptConsent();
  }

  decline(): void {
    this.analytics.declineConsent();
  }
}

