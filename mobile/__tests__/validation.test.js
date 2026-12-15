/**
 * Mobile utility tests — run with: node --test __tests__/
 * Tests pure validation and formatting logic used across the app.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';

// --- Validation logic (mirrors mobile/src/lib/validation.ts) ---

function validateRequired(value, fieldLabel) {
  if (!value || value.trim().length < 1) return `Please enter your ${fieldLabel}`;
  return null;
}

function validatePhone(phone) {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10) return 'Please enter a valid 10-digit phone number';
  if (digits.length > 12) return 'Phone number is too long';
  return null;
}

function validateEmail(email) {
  if (!email.trim()) return null;
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!re.test(email.trim())) return 'Please enter a valid email address';
  return null;
}

function validateBhk(value) {
  if (!value.trim()) return null;
  const n = Number(value);
  if (Number.isNaN(n) || n < 1 || n > 9) return 'Please enter a valid BHK (1–9)';
  return null;
}

function validatePrice(value) {
  if (!value.trim()) return null;
  const n = Number(value.replace(/[^0-9.]/g, ''));
  if (Number.isNaN(n) || n <= 0) return 'Please enter a valid price';
  return null;
}

describe('validateRequired', () => {
  it('returns null for non-empty value', () => {
    assert.strictEqual(validateRequired('John', 'name'), null);
  });
  it('returns error for empty value', () => {
    assert.strictEqual(validateRequired('', 'name'), 'Please enter your name');
  });
  it('returns error for whitespace-only value', () => {
    assert.strictEqual(validateRequired('   ', 'name'), 'Please enter your name');
  });
});

describe('validatePhone', () => {
  it('accepts 10-digit number', () => {
    assert.strictEqual(validatePhone('9840012345'), null);
  });
  it('accepts 12-digit number with country code', () => {
    assert.strictEqual(validatePhone('+919840012345'), null);
  });
  it('rejects too-short number', () => {
    assert.strictEqual(
      validatePhone('98400123'),
      'Please enter a valid 10-digit phone number',
    );
  });
  it('rejects too-long number', () => {
    assert.strictEqual(
      validatePhone('9840012345678'),
      'Phone number is too long',
    );
  });
  it('strips non-digits before counting', () => {
    assert.strictEqual(validatePhone('+91 98400 12345'), null);
  });
});

describe('validateEmail', () => {
  it('accepts valid email', () => {
    assert.strictEqual(validateEmail('user@example.com'), null);
  });
  it('returns null for empty email (optional)', () => {
    assert.strictEqual(validateEmail(''), null);
  });
  it('rejects invalid email', () => {
    assert.strictEqual(
      validateEmail('not-an-email'),
      'Please enter a valid email address',
    );
  });
});

describe('validateBhk', () => {
  it('accepts 1-9', () => {
    assert.strictEqual(validateBhk('3'), null);
    assert.strictEqual(validateBhk('1'), null);
    assert.strictEqual(validateBhk('9'), null);
  });
  it('returns null for empty (optional)', () => {
    assert.strictEqual(validateBhk(''), null);
  });
  it('rejects 0', () => {
    assert.strictEqual(
      validateBhk('0'),
      'Please enter a valid BHK (1–9)',
    );
  });
  it('rejects 10', () => {
    assert.strictEqual(
      validateBhk('10'),
      'Please enter a valid BHK (1–9)',
    );
  });
});

describe('validatePrice', () => {
  it('accepts positive price', () => {
    assert.strictEqual(validatePrice('1250000'), null);
    assert.strictEqual(validatePrice('1.25 Cr'), null);
  });
  it('returns null for empty (optional)', () => {
    assert.strictEqual(validatePrice(''), null);
  });
  it('rejects zero', () => {
    assert.strictEqual(
      validatePrice('0'),
      'Please enter a valid price',
    );
  });
  it('rejects non-numeric', () => {
    assert.strictEqual(
      validatePrice('abc'),
      'Please enter a valid price',
    );
  });
});

// --- Format logic (mirrors mobile/src/lib/format.ts) ---

function trimZero(value) {
  const fixed = value.toFixed(2);
  return fixed.endsWith('.00') ? String(Math.round(value)) : fixed;
}

function formatPrice(value) {
  if (value === null || value === '') return 'Price on request';
  const amount = Number(value);
  if (Number.isNaN(amount)) return 'Price on request';
  if (amount >= 10000000) {
    const crore = amount / 10000000;
    return `₹${trimZero(crore)} Cr`;
  }
  if (amount >= 100000) {
    const lakh = amount / 100000;
    return `₹${trimZero(lakh)} L`;
  }
  return `₹${amount.toLocaleString('en-IN')}`;
}

function formatCount(value) {
  const n = Number(value ?? 0);
  if (Number.isNaN(n)) return '0';
  if (n >= 1000000) return `${trimZero(n / 1000000)}M`;
  if (n >= 1000) return `${trimZero(n / 1000)}k`;
  return String(n);
}

describe('formatPrice', () => {
  it('formats crores', () => {
    assert.strictEqual(formatPrice(12500000), '₹1.25 Cr');
  });
  it('formats lakhs', () => {
    assert.strictEqual(formatPrice(1890000), '₹18.90 L');
  });
  it('formats thousands', () => {
    assert.strictEqual(formatPrice(45000), '₹45,000');
  });
  it('returns price on request for null', () => {
    assert.strictEqual(formatPrice(null), 'Price on request');
  });
  it('returns price on request for empty string', () => {
    assert.strictEqual(formatPrice(''), 'Price on request');
  });
});

describe('formatCount', () => {
  it('formats millions', () => {
    assert.strictEqual(formatCount(1500000), '1.50M');
  });
  it('formats thousands', () => {
    assert.strictEqual(formatCount(3400), '3.40k');
  });
  it('returns plain number for small values', () => {
    assert.strictEqual(formatCount(42), '42');
  });
  it('handles null/undefined', () => {
    assert.strictEqual(formatCount(null), '0');
    assert.strictEqual(formatCount(undefined), '0');
  });
});
