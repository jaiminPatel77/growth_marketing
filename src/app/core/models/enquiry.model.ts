import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export const ALLOWED_ENQUIRY_SERVICES = [
  'Social Media Marketing',
  'Meta Ads',
  'Video & Reels Production',
  'Creative Design',
  'Company Website Development',
  'Not sure yet'
] as const;

export type EnquiryServiceOption = (typeof ALLOWED_ENQUIRY_SERVICES)[number] | '';

export interface EnquirySubmissionInput {
  name: string;
  phone: string;
  email?: string;
  business?: string;
  service?: string;
  message?: string;
  honeypot?: string;
  sourcePage?: string;
}

export interface EnquirySubmissionResult {
  ok: boolean;
  enquiryId?: string;
  submittedAt?: string;
  message: string;
  duplicate?: boolean;
  code?: string;
}

export interface NormalizedPhoneResult {
  valid: boolean;
  normalized: string;
  digits10: string;
}

/**
 * Normalizes and validates an Indian mobile number with optional +91 / 91 / 0 prefix.
 * Valid 10-digit Indian mobile numbers start with 6, 7, 8, or 9.
 */
export function normalizeIndianPhone(rawValue: unknown): NormalizedPhoneResult {
  if (typeof rawValue !== 'string' && typeof rawValue !== 'number') {
    return { valid: false, normalized: '', digits10: '' };
  }

  const cleaned = String(rawValue).trim().replace(/[\s().-]+/g, '');
  if (!cleaned) {
    return { valid: false, normalized: '', digits10: '' };
  }

  let digits = cleaned;
  if (digits.startsWith('+91')) {
    digits = digits.slice(3);
  } else if (digits.startsWith('91') && digits.length === 12) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1);
  }

  if (!/^[6-9]\d{9}$/.test(digits)) {
    return { valid: false, normalized: '', digits10: '' };
  }

  return {
    valid: true,
    digits10: digits,
    normalized: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`
  };
}

/**
 * Angular validator for Indian mobile numbers (required field).
 */
export function indianMobileValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw = String(control.value ?? '').trim();
    if (!raw) {
      return null; // Handled by Validators.required
    }
    const result = normalizeIndianPhone(raw);
    return result.valid ? null : { invalidIndianPhone: true };
  };
}

/**
 * Angular validator requiring non-whitespace characters when a field is required.
 */
export function trimmedRequiredValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw = String(control.value ?? '').trim();
    return raw.length > 0 ? null : { required: true };
  };
}

/**
 * Angular validator for optional email: passes when blank, validates format when provided.
 */
export function optionalEmailValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw = String(control.value ?? '').trim();
    if (!raw) {
      return null;
    }
    const valid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(raw);
    return valid ? null : { email: true };
  };
}

