import { InjectionToken } from '@angular/core';
import { environment } from '../../../environments/environment';

export interface IntegrationConfig {
  /** Deployed Google Apps Script Web App `/exec` URL (empty until user completes deployment). */
  appsScriptDeploymentUrl: string;
  /** Documented blog cache refresh interval in milliseconds (default: 5 minutes). */
  blogCacheTtlMs: number;
  /** Timeout for establishing the Apps Script HtmlService iframe bridge. */
  bridgeInitTimeoutMs: number;
  /** Timeout for individual bridge operations (submitEnquiry / getPublishedBlogs). */
  bridgeRequestTimeoutMs: number;
  /** Explicitly allows local sample blog preview ONLY in development when URL is unconfigured. */
  allowDevMockFallback: boolean;
  /** Google Analytics 4 Measurement ID (configured in production builds only). */
  gaMeasurementId?: string;
}

export const INTEGRATION_CONFIG = new InjectionToken<IntegrationConfig>('INTEGRATION_CONFIG', {
  providedIn: 'root',
  factory: () => ({
    appsScriptDeploymentUrl: environment.appsScriptDeploymentUrl,
    blogCacheTtlMs: environment.blogCacheTtlMs,
    bridgeInitTimeoutMs: environment.bridgeInitTimeoutMs,
    bridgeRequestTimeoutMs: environment.bridgeRequestTimeoutMs,
    allowDevMockFallback: environment.allowDevMockFallback,
    gaMeasurementId: environment.gaMeasurementId
  })
});

