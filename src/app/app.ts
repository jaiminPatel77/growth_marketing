import { Component, OnInit, inject } from '@angular/core';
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
export class App implements OnInit {
  private readonly analytics = inject(AnalyticsService);

  ngOnInit(): void {
    this.analytics.initialize();
  }
}
