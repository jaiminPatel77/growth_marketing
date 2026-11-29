import { TestBed } from '@angular/core/testing';
import { AppsScriptBridgeService, BridgeError } from './apps-script-bridge.service';
import { INTEGRATION_CONFIG } from '../config/integration.config';

describe('AppsScriptBridgeService', () => {
  let service: AppsScriptBridgeService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        AppsScriptBridgeService,
        {
          provide: INTEGRATION_CONFIG,
          useValue: {
            appsScriptDeploymentUrl: 'https://script.google.com/macros/s/AKfycbTest123/exec',
            blogCacheTtlMs: 300000,
            bridgeInitTimeoutMs: 5000,
            bridgeRequestTimeoutMs: 5000,
            allowDevMockFallback: false
          }
        }
      ]
    });
    service = TestBed.inject(AppsScriptBridgeService);
  });

  afterEach(() => {
    service.ngOnDestroy();
  });

  it('reports configured for valid https Apps Script URL', () => {
    expect(service.isConfigured()).toBe(true);
  });

  it('ignores spoofed messages from untrusted origins and accepts valid googleusercontent bridge', async () => {
    const mockBridgeWin = {
      postMessage: vi.fn((msg: { requestId: string; bridgeToken: string }) => {
        // Respond asynchronously via window message event
        setTimeout(() => {
          window.dispatchEvent(
            new MessageEvent('message', {
              origin: 'https://n-abc123-script.googleusercontent.com',
              source: mockBridgeWin as unknown as Window,
              data: {
                type: 'GMS_BRIDGE_RESPONSE',
                bridgeToken: msg.bridgeToken,
                requestId: msg.requestId,
                ok: true,
                data: { ok: true, posts: [] }
              }
            })
          );
        }, 0);
      })
    };

    const invokePromise = service.invoke<{ ok: boolean; posts: unknown[] }>('getPublishedBlogs');

    // Inspect created iframe to grab the generated bridgeToken
    const iframe = document.querySelector('iframe[title="Google Apps Script Backend Bridge"]') as HTMLIFrameElement;
    expect(iframe).toBeTruthy();
    const token = new URL(iframe.src).searchParams.get('bridgeToken')!;
    expect(token.length).toBeGreaterThanOrEqual(16);

    // 1. Dispatch spoofed GMS_BRIDGE_READY from evil origin (must be ignored)
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://evil.example',
        source: mockBridgeWin as unknown as Window,
        data: { type: 'GMS_BRIDGE_READY', bridgeToken: token }
      })
    );

    // 2. Dispatch valid GMS_BRIDGE_READY from Google Apps Script sandbox origin
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://n-abc123-script.googleusercontent.com',
        source: mockBridgeWin as unknown as Window,
        data: { type: 'GMS_BRIDGE_READY', bridgeToken: token }
      })
    );

    const result = await invokePromise;
    expect(result.ok).toBe(true);
    expect(mockBridgeWin.postMessage).toHaveBeenCalledTimes(1);
  });

  it('cleans up iframe on resetBridge and rejects pending calls', async () => {
    const promise = service.invoke('getPublishedBlogs');
    const iframeBefore = document.querySelector('iframe[title="Google Apps Script Backend Bridge"]');
    expect(iframeBefore).toBeTruthy();

    service.resetBridge();

    await expect(promise).rejects.toBeInstanceOf(BridgeError);
    const iframeAfter = document.querySelector('iframe[title="Google Apps Script Backend Bridge"]');
    expect(iframeAfter).toBeNull();
  });
});

