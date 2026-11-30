/**
 * Production environment configuration.
 *
 * IMPORTANT:
 * After deploying the Google Apps Script Web App (see GOOGLE-SHEETS-SETUP.md),
 * paste your real `/exec` URL into `appsScriptDeploymentUrl`.
 * Never put OAuth tokens, private keys, or spreadsheet credentials here.
 */
export const environment = {
  production: true,
  appsScriptDeploymentUrl: 'https://script.google.com/macros/s/AKfycbzXnAY15gmnp4wunCZt9D6cC6z_V5xPPbFOXy3vXG0KvbOQEDrpKscIjvcS0GPGgsgr/exec',
  blogCacheTtlMs: 5 * 60 * 1000, // 5 minutes
  bridgeInitTimeoutMs: 12000,
  bridgeRequestTimeoutMs: 18000,
  allowDevMockFallback: false,
  gaMeasurementId: 'G-QVQ60V6G6L'
};

