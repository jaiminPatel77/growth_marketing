/**
 * Development environment configuration.
 *
 * Paste your Google Apps Script `/exec` URL into `appsScriptDeploymentUrl`
 * when testing live Google Sheets integration from `http://localhost:4200`.
 * When left empty in development, the blog page explicitly indicates that
 * local preview data is being shown instead of live Sheet content.
 */
export const environment = {
  production: false,
  appsScriptDeploymentUrl: 'https://script.google.com/macros/s/AKfycbzXnAY15gmnp4wunCZt9D6cC6z_V5xPPbFOXy3vXG0KvbOQEDrpKscIjvcS0GPGgsgr/exec',
  blogCacheTtlMs: 5 * 60 * 1000, // 5 minutes
  bridgeInitTimeoutMs: 12000,
  bridgeRequestTimeoutMs: 18000,
  allowDevMockFallback: true,
  /** Left empty in local development to prevent polluting GA4 production data. */
  gaMeasurementId: ''
};