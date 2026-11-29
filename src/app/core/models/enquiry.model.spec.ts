import { FormControl } from '@angular/forms';
import {
  indianMobileValidator,
  normalizeIndianPhone,
  optionalEmailValidator,
  trimmedRequiredValidator
} from './enquiry.model';

describe('enquiry.model validators & phone normalization', () => {
  it('normalizes valid Indian mobile numbers with optional +91, 91, or 0 prefix', () => {
    expect(normalizeIndianPhone('9876543210')).toEqual({
      valid: true,
      digits10: '9876543210',
      normalized: '+91 98765 43210'
    });
    expect(normalizeIndianPhone('+91 98765-43210')).toEqual({
      valid: true,
      digits10: '9876543210',
      normalized: '+91 98765 43210'
    });
    expect(normalizeIndianPhone('919876543210')).toEqual({
      valid: true,
      digits10: '9876543210',
      normalized: '+91 98765 43210'
    });
    expect(normalizeIndianPhone('09876543210')).toEqual({
      valid: true,
      digits10: '9876543210',
      normalized: '+91 98765 43210'
    });
  });

  it('rejects invalid Indian mobile numbers', () => {
    expect(normalizeIndianPhone('1234567890').valid).toBe(false);
    expect(normalizeIndianPhone('98765').valid).toBe(false);
    expect(normalizeIndianPhone('abc9876543210').valid).toBe(false);
    expect(normalizeIndianPhone('').valid).toBe(false);
  });

  it('validates phone control using indianMobileValidator', () => {
    const validator = indianMobileValidator();
    expect(validator(new FormControl('+91 9876543210'))).toBeNull();
    expect(validator(new FormControl('5123456789'))).toEqual({ invalidIndianPhone: true });
  });

  it('validates optional email only when non-empty', () => {
    const validator = optionalEmailValidator();
    expect(validator(new FormControl(''))).toBeNull();
    expect(validator(new FormControl('   '))).toBeNull();
    expect(validator(new FormControl('founder@brand.in'))).toBeNull();
    expect(validator(new FormControl('not-an-email'))).toEqual({ email: true });
  });

  it('requires non-whitespace text via trimmedRequiredValidator', () => {
    const validator = trimmedRequiredValidator();
    expect(validator(new FormControl('   '))).toEqual({ required: true });
    expect(validator(new FormControl('Aarav'))).toBeNull();
  });
});

