import { Injectable, Inject, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { AppsScriptBridgeService, BridgeError } from './apps-script-bridge.service';
import {
  ALLOWED_ENQUIRY_SERVICES,
  EnquirySubmissionInput,
  EnquirySubmissionResult,
  normalizeIndianPhone
} from '../models/enquiry.model';

interface AppsScriptEnquiryResponse {
  ok?: boolean;
  enquiryId?: string;
  submittedAt?: string;
  message?: string;
  duplicate?: boolean;
  code?: string;
  error?: string;
}

@Injectable({
  providedIn: 'root'
})
export class EnquiryService {
  private readonly bridge = inject(AppsScriptBridgeService);
  private readonly isBrowser: boolean;
  private isRequestInFlight = false;

  constructor(@Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  isBackendConfigured(): boolean {
    return this.bridge.isConfigured();
  }

  /**
   * Validates, trims, and submits an enquiry to the private Enquiries Google Sheet
   * via the Apps Script bridge. Resolves ONLY with server-confirmed status.
   */
  async submitEnquiry(input: EnquirySubmissionInput): Promise<EnquirySubmissionResult> {
    if (this.isRequestInFlight) {
      return {
        ok: false,
        code: 'SUBMISSION_IN_PROGRESS',
        message: 'Your enquiry is already being submitted. Please wait a moment.'
      };
    }

    const name = String(input.name ?? '').trim();
    if (name.length < 2) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Please enter your name (at least 2 characters).'
      };
    }

    const phoneResult = normalizeIndianPhone(input.phone);
    if (!phoneResult.valid) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Please enter a valid 10-digit Indian mobile number (with optional +91).'
      };
    }

    const email = String(input.email ?? '').trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Please enter a valid email address.'
      };
    }

    const business = String(input.business ?? '').trim().slice(0, 100);
    const service = String(input.service ?? '').trim();
    if (service && !ALLOWED_ENQUIRY_SERVICES.includes(service as (typeof ALLOWED_ENQUIRY_SERVICES)[number])) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Please select a valid service option.'
      };
    }

    const message = String(input.message ?? '').trim().slice(0, 1000);
    const honeypot = String(input.honeypot ?? '').trim();
    const sourcePage =
      input.sourcePage?.trim() ||
      (this.isBrowser && typeof window !== 'undefined' ? window.location.href : '');

    if (!this.bridge.isConfigured()) {
      return {
        ok: false,
        code: 'NOT_CONFIGURED',
        message:
          'Enquiry submission is not connected to Google Sheets yet. Please complete the Google Apps Script setup in GOOGLE-SHEETS-SETUP.md.'
      };
    }

    if (this.isPreviewHost()) {
      return {
        ok: false,
        code: 'PREVIEW_SAFEGUARD',
        message:
          'Preview deployment safeguard: enquiry writes to the live Google Sheet are disabled on *.vercel.app preview URLs to protect production lead data.'
      };
    }

    this.isRequestInFlight = true;
    const requestId = this.bridge.createRequestId('enq');

    try {
      const response = await this.bridge.invoke<AppsScriptEnquiryResponse>(
        'submitEnquiry',
        {
          requestId,
          name: name.slice(0, 100),
          phone: phoneResult.normalized,
          email: email.slice(0, 150),
          business,
          service,
          message,
          honeypot,
          sourcePage: sourcePage.slice(0, 300)
        },
        requestId
      );

      if (response && response.ok === true && typeof response.enquiryId === 'string' && response.enquiryId) {
        return {
          ok: true,
          enquiryId: response.enquiryId,
          submittedAt: response.submittedAt,
          duplicate: Boolean(response.duplicate),
          message:
            response.message ||
            'Thank you! Your enquiry has been saved and our team will reach out shortly.'
        };
      }

      return {
        ok: false,
        code: response?.code || 'UNCONFIRMED_SAVE',
        message:
          response?.error ||
          'We could not confirm that your enquiry was saved. Please try again.'
      };
    } catch (err) {
      if (err instanceof BridgeError) {
        return {
          ok: false,
          code: err.code,
          message: err.message
        };
      }
      return {
        ok: false,
        code: 'UNKNOWN_ERROR',
        message: 'Something went wrong while sending your enquiry. Please try again.'
      };
    } finally {
      this.isRequestInFlight = false;
    }
  }

  private isPreviewHost(): boolean {
    return (
      this.isBrowser &&
      typeof window !== 'undefined' &&
      /\.vercel\.app$/i.test(window.location.hostname)
    );
  }
}

