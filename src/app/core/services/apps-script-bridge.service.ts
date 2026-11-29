import {
  Injectable,
  Inject,
  PLATFORM_ID,
  OnDestroy,
  inject
} from '@angular/core';
import { isPlatformBrowser, DOCUMENT } from '@angular/common';
import { INTEGRATION_CONFIG } from '../config/integration.config';

export type BridgeAction = 'submitEnquiry' | 'getPublishedBlogs';

export class BridgeError extends Error {
  constructor(
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'BridgeError';
  }
}

interface PendingBridgeRequest<T = unknown> {
  resolve: (value: T) => void;
  reject: (reason: BridgeError) => void;
  timeoutId: ReturnType<typeof setTimeout>;
}

/**
 * Cross-origin communication service for Google Apps Script HtmlService Web App.
 *
 * Uses a hidden iframe + `google.script.run` + `window.postMessage` with:
 * - Explicit deployment origin & Google Apps Script sandbox origin validation
 * - Per-session random bridgeToken binding
 * - Strict `event.source` and message type checks
 * - Correlated request IDs and request timeouts
 * - Proper listener & DOM cleanup on destroy or failure
 */
@Injectable({
  providedIn: 'root'
})
export class AppsScriptBridgeService implements OnDestroy {
  private readonly config = inject(INTEGRATION_CONFIG);
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser: boolean;

  private iframeEl: HTMLIFrameElement | null = null;
  private bridgeWindow: Window | null = null;
  private bridgeOrigin = '';
  private configuredOrigin = '';
  private bridgeToken = '';
  private isListenerAttached = false;

  private initPromise: Promise<void> | null = null;
  private resolveInit: (() => void) | null = null;
  private rejectInit: ((err: BridgeError) => void) | null = null;
  private initTimeoutId: ReturnType<typeof setTimeout> | null = null;

  private readonly pendingRequests = new Map<string, PendingBridgeRequest<unknown>>();

  constructor(@Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  /**
   * Returns true if a valid Apps Script deployment URL has been configured.
   */
  isConfigured(): boolean {
    return Boolean(this.getValidatedDeploymentUrl());
  }

  /**
   * Generates a unique request correlation ID safe for Apps Script validation.
   */
  createRequestId(prefix = 'req'): string {
    const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'req';
    return `${cleanPrefix}_${this.generateRandomToken(20)}`;
  }

  /**
   * Invokes an allowlisted Apps Script operation over the iframe postMessage bridge.
   */
  async invoke<TResponse>(
    action: BridgeAction,
    payload?: Record<string, unknown>,
    explicitRequestId?: string
  ): Promise<TResponse> {
    if (!this.isBrowser) {
      throw new BridgeError('NOT_BROWSER', 'Apps Script bridge requires a browser environment.');
    }

    const deploymentUrl = this.getValidatedDeploymentUrl();
    if (!deploymentUrl) {
      throw new BridgeError(
        'NOT_CONFIGURED',
        'Google Apps Script backend URL is not configured yet.'
      );
    }

    await this.ensureBridgeReady(deploymentUrl);

    if (!this.bridgeWindow || !this.bridgeOrigin) {
      throw new BridgeError(
        'BRIDGE_UNAVAILABLE',
        'Unable to connect to the backend service. Please try again.'
      );
    }

    const requestId =
      explicitRequestId && /^[a-zA-Z0-9_-]{8,64}$/.test(explicitRequestId)
        ? explicitRequestId
        : this.createRequestId(action === 'submitEnquiry' ? 'enq' : 'blog');

    return new Promise<TResponse>((resolve, reject) => {
      const timeoutMs = Math.max(3000, this.config.bridgeRequestTimeoutMs || 18000);
      const timeoutId = setTimeout(() => {
        this.pendingRequests.delete(requestId);
        reject(
          new BridgeError(
            'REQUEST_TIMEOUT',
            'The request took too long to respond. Please check your connection and try again.'
          )
        );
      }, timeoutMs);

      this.pendingRequests.set(requestId, {
        resolve: resolve as (value: unknown) => void,
        reject,
        timeoutId
      });

      try {
        this.bridgeWindow!.postMessage(
          {
            type: 'GMS_BRIDGE_REQUEST',
            bridgeToken: this.bridgeToken,
            requestId,
            action,
            payload: payload ?? {}
          },
          this.bridgeOrigin
        );
      } catch {
        clearTimeout(timeoutId);
        this.pendingRequests.delete(requestId);
        this.resetBridge();
        reject(
          new BridgeError(
            'POST_MESSAGE_FAILED',
            'Could not send request to the backend bridge. Please try again.'
          )
        );
      }
    });
  }

  /**
   * Tears down the current iframe bridge so a future request starts cleanly.
   */
  resetBridge(): void {
    if (this.initTimeoutId !== null) {
      clearTimeout(this.initTimeoutId);
      this.initTimeoutId = null;
    }

    if (this.rejectInit) {
      this.rejectInit(
        new BridgeError('BRIDGE_RESET', 'Backend bridge connection was reset.')
      );
    }
    this.resolveInit = null;
    this.rejectInit = null;
    this.initPromise = null;

    for (const [id, pending] of this.pendingRequests.entries()) {
      clearTimeout(pending.timeoutId);
      pending.reject(
        new BridgeError('BRIDGE_RESET', 'Connection was reset before request completed.')
      );
      this.pendingRequests.delete(id);
    }

    if (this.iframeEl && this.iframeEl.parentNode) {
      this.iframeEl.parentNode.removeChild(this.iframeEl);
    }
    this.iframeEl = null;
    this.bridgeWindow = null;
    this.bridgeOrigin = '';
    this.configuredOrigin = '';
    this.bridgeToken = '';

    if (this.isBrowser && this.isListenerAttached && typeof window !== 'undefined') {
      window.removeEventListener('message', this.handleWindowMessage, false);
      this.isListenerAttached = false;
    }
  }

  ngOnDestroy(): void {
    this.resetBridge();
  }

  private async ensureBridgeReady(deploymentUrl: URL): Promise<void> {
    if (this.bridgeWindow && this.bridgeOrigin) {
      return;
    }

    if (this.initPromise) {
      return this.initPromise;
    }

    this.configuredOrigin = deploymentUrl.origin;
    this.bridgeToken = this.generateRandomToken(32);

    if (!this.isListenerAttached) {
      window.addEventListener('message', this.handleWindowMessage, false);
      this.isListenerAttached = true;
    }

    this.initPromise = new Promise<void>((resolve, reject) => {
      this.resolveInit = resolve;
      this.rejectInit = reject;

      const initTimeoutMs = Math.max(3000, this.config.bridgeInitTimeoutMs || 12000);
      this.initTimeoutId = setTimeout(() => {
        const timeoutErr = new BridgeError(
          'BRIDGE_TIMEOUT',
          'Could not establish a connection to Google Sheets backend. Please check your internet connection or try again.'
        );
        this.rejectInit = null;
        this.resolveInit = null;
        this.resetBridge();
        reject(timeoutErr);
      }, initTimeoutMs);

      const bridgeSrc = new URL(deploymentUrl.toString());
      bridgeSrc.searchParams.set('origin', window.location.origin);
      bridgeSrc.searchParams.set('bridgeToken', this.bridgeToken);

      const iframe = this.document.createElement('iframe');
      iframe.src = bridgeSrc.toString();
      iframe.title = 'Google Apps Script Backend Bridge';
      iframe.setAttribute('aria-hidden', 'true');
      iframe.tabIndex = -1;
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.style.position = 'absolute';
      iframe.style.left = '-9999px';
      iframe.style.top = '-9999px';
      iframe.style.visibility = 'hidden';

      iframe.addEventListener('error', () => {
        if (this.rejectInit) {
          const loadErr = new BridgeError(
            'BRIDGE_LOAD_ERROR',
            'Failed to load the Google Apps Script backend bridge.'
          );
          const rejectFn = this.rejectInit;
          this.rejectInit = null;
          this.resolveInit = null;
          this.resetBridge();
          rejectFn(loadErr);
        }
      });

      this.iframeEl = iframe;
      this.document.body.appendChild(iframe);
    });

    return this.initPromise;
  }

  private readonly handleWindowMessage = (event: MessageEvent): void => {
    if (!event.data || typeof event.data !== 'object' || Array.isArray(event.data)) {
      return;
    }

    const msg = event.data as Record<string, unknown>;
    const msgType = msg['type'];

    if (msgType === 'GMS_BRIDGE_READY') {
      if (!this.isAllowedBridgeOrigin(event.origin)) {
        return;
      }
      if (msg['bridgeToken'] !== this.bridgeToken) {
        return;
      }
      if (!event.source || typeof (event.source as Window).postMessage !== 'function') {
        return;
      }

      this.bridgeWindow = event.source as Window;
      this.bridgeOrigin = event.origin;

      if (this.initTimeoutId !== null) {
        clearTimeout(this.initTimeoutId);
        this.initTimeoutId = null;
      }
      if (this.resolveInit) {
        const resolveFn = this.resolveInit;
        this.resolveInit = null;
        this.rejectInit = null;
        resolveFn();
      }
      return;
    }

    if (msgType === 'GMS_BRIDGE_RESPONSE') {
      if (event.source !== this.bridgeWindow) {
        return;
      }
      if (event.origin !== this.bridgeOrigin) {
        return;
      }
      if (msg['bridgeToken'] !== this.bridgeToken) {
        return;
      }

      const requestId = msg['requestId'];
      if (typeof requestId !== 'string') {
        return;
      }

      const pending = this.pendingRequests.get(requestId);
      if (!pending) {
        return;
      }

      clearTimeout(pending.timeoutId);
      this.pendingRequests.delete(requestId);

      if (msg['ok'] === true) {
        pending.resolve(msg['data']);
      } else {
        const code = typeof msg['code'] === 'string' && msg['code'] ? msg['code'] : 'BACKEND_ERROR';
        const errorMsg =
          typeof msg['error'] === 'string' && msg['error']
            ? msg['error']
            : 'The server could not complete this request.';
        pending.reject(new BridgeError(code, errorMsg));
      }
    }
  };

  private isAllowedBridgeOrigin(origin: string): boolean {
    if (!origin || !this.configuredOrigin) {
      return false;
    }
    if (origin === this.configuredOrigin) {
      return true;
    }
    if (this.configuredOrigin === 'https://script.google.com') {
      return (
        origin === 'https://script.googleusercontent.com' ||
        /^https:\/\/[a-z0-9-]+-script\.googleusercontent\.com$/i.test(origin)
      );
    }
    return false;
  }

  private getValidatedDeploymentUrl(): URL | null {
    const raw = String(this.config.appsScriptDeploymentUrl || '').trim();
    if (!raw) {
      return null;
    }
    try {
      const parsed = new URL(raw);
      const isHttps = parsed.protocol === 'https:';
      const isLocalTestOrigin =
        parsed.protocol === 'http:' &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
      if (!isHttps && !isLocalTestOrigin) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  private generateRandomToken(length: number): string {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
    const result: string[] = [];

    if (this.isBrowser && typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(length);
      crypto.getRandomValues(bytes);
      for (let i = 0; i < length; i++) {
        result.push(alphabet[bytes[i] % alphabet.length]);
      }
      return result.join('');
    }

    for (let i = 0; i < length; i++) {
      result.push(alphabet[Math.floor(Math.random() * alphabet.length)]);
    }
    return result.join('');
  }
}

