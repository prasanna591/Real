export function validateRequired(value: string, fieldLabel: string): string | null {
  if (!value || value.trim().length < 1) return `Please enter your ${fieldLabel}`;
  return null;
}

export function validatePhone(phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10) return 'Please enter a valid 10-digit phone number';
  if (digits.length > 12) return 'Phone number is too long';
  return null;
}

export function validateEmail(email: string): string | null {
  if (!email.trim()) return null;
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!re.test(email.trim())) return 'Please enter a valid email address';
  return null;
}

export function validateBhk(value: string): string | null {
  if (!value.trim()) return null;
  const n = Number(value);
  if (Number.isNaN(n) || n < 1 || n > 9) return 'Please enter a valid BHK (1–9)';
  return null;
}

export function validatePrice(value: string): string | null {
  if (!value.trim()) return null;
  const n = Number(value.replace(/[^0-9.]/g, ''));
  if (Number.isNaN(n) || n <= 0) return 'Please enter a valid price';
  return null;
}
