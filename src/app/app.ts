import { Component, OnInit, AfterViewInit, Inject, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { RouterOutlet } from '@angular/router';
import { HeaderComponent } from './shared/components/header/header.component';
import { FooterComponent } from './shared/components/footer/footer.component';
import { ToastComponent } from './shared/components/toast/toast.component';
import { WelcomeIntroComponent } from './shared/components/welcome-intro/welcome-intro.component';
import { ConsentBannerComponent } from './shared/components/consent-banner/consent-banner.component';
import { AnalyticsService } from './core/services/analytics.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    WelcomeIntroComponent,
    HeaderComponent,
    RouterOutlet,
    FooterComponent,
    ToastComponent,
    ConsentBannerComponent
  ],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit, AfterViewInit {
  private readonly analytics = inject(AnalyticsService);
  private readonly isBrowser: boolean;

  constructor(@Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  ngOnInit(): void {
    this.analytics.initialize();
  }

  ngAfterViewInit(): void {
    if (!this.isBrowser || typeof window === 'undefined') {
      return;
    }
    const win = window as unknown as Record<string, unknown>;
    win['__gmsAppReady'] = true;
    // Backstop cleanup in case WelcomeIntroComponent is absent or bypassed.
    setTimeout(() => {
      const releaseFn = win['__gmsReleaseBootCover'];
      if (typeof releaseFn === 'function') {
        (releaseFn as (imm?: boolean) => void)(false);
      }
    }, 1500);
  }
}
