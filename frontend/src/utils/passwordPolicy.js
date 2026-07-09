/**
 * passwordPolicy.js — Shared frontend mirror of the backend password policy
 * enforced in backend/src/services/authService.js (validatePasswordPolicy).
 *
 * AUDIT-SEC-06: Login.jsx previously showed "mínimo 6 caracteres" while the
 * backend actually requires 8+ chars, 1 digit, 1 uppercase and 1 special char.
 * This mismatch let users type a password the UI accepted but the API
 * rejected. Centralizing the rules here keeps signup screens in sync with
 * the real backend policy without duplicating the regexes per component.
 */

export const PASSWORD_MIN_LENGTH = 8;

const DIGIT_REGEX         = /[0-9]/;
const UPPERCASE_REGEX     = /[A-Z]/;
const SPECIAL_CHARS_REGEX = /[-*?!@#$/()\\{}=.,;%_^+]/;

// Returns a boolean map of which password policy rules the given password satisfies.
export function checkPasswordRequirements(password) {
  return {
    minLength:      password.length >= PASSWORD_MIN_LENGTH,
    hasNumber:      DIGIT_REGEX.test(password),
    hasUppercase:   UPPERCASE_REGEX.test(password),
    hasSpecialChar: SPECIAL_CHARS_REGEX.test(password),
  };
}

// Requirement items in check order — reused by any visual checklist component.
export const PASSWORD_REQUIREMENT_ITEMS = [
  { key: 'minLength',      label: `Mínimo ${PASSWORD_MIN_LENGTH} caracteres` },
  { key: 'hasNumber',      label: 'Al menos 1 número' },
  { key: 'hasUppercase',   label: 'Al menos 1 letra mayúscula' },
  { key: 'hasSpecialChar', label: 'Al menos 1 carácter especial (-*?!@#$/(){}=.,;%_^+)' },
];

// Returns the first failing requirement message, or null when the password is valid.
// Mirrors the message wording used by the backend's validatePasswordPolicy().
export function getFirstPasswordPolicyError(password) {
  const req = checkPasswordRequirements(password);
  if (!req.minLength) return `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres`;
  if (!req.hasNumber) return 'La contraseña debe incluir al menos un número';
  if (!req.hasUppercase) return 'La contraseña debe incluir al menos una letra mayúscula';
  if (!req.hasSpecialChar) return 'La contraseña debe incluir al menos un carácter especial (-*?!@#$/(){}=.,;%_^+)';
  return null;
}
