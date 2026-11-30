export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// 'empty' | 'invalid' | 'wrong-domain' | 'verified'
export function emailStatus(email, domain) {
  const v = email.trim();
  if (!v) return 'empty';
  if (!EMAIL_RE.test(v)) return 'invalid';
  return v.toLowerCase().endsWith(`@${domain}`) ? 'verified' : 'wrong-domain';
}

export const PASSWORD_CHECKS = [
  { key: 'length', label: '8+ characters', test: (p) => p.length >= 8 },
  { key: 'case', label: 'Upper and lower case', test: (p) => /[a-z]/.test(p) && /[A-Z]/.test(p) },
  { key: 'number', label: 'A number', test: (p) => /\d/.test(p) },
  { key: 'symbol', label: 'A symbol', test: (p) => /[^A-Za-z0-9]/.test(p) },
];

// 0 to 4
export const scorePassword = (p) => PASSWORD_CHECKS.filter((c) => c.test(p)).length;

export function validateRegister(f, { isEmailTaken, domain }) {
  const e = {};
  const name = f.name.trim();
  if (name.length < 3) e.name = 'Enter your full name (min 3 characters).';
  else if (!/^[\p{L}][\p{L} .'-]*$/u.test(name)) e.name = 'Name can only contain letters and spaces.';

  if (!/^[A-Za-z0-9-]{4,16}$/.test(f.studentId.trim())) e.studentId = 'Enter a valid ID (4-16 letters, numbers or dashes).';

  const status = emailStatus(f.email, domain || '');
  if (status === 'empty') e.email = 'University email is required.';
  else if (status === 'invalid') e.email = 'Enter a valid email address.';
  else if (domain && status === 'wrong-domain') e.email = `Use your university email (@${domain}).`;
  else if (isEmailTaken?.(f.email)) e.email = 'This email is already registered.';

  if (!f.password) e.password = 'Password is required.';
  else if (f.password.length < 8) e.password = 'Use at least 8 characters.';
  else if (scorePassword(f.password) < 3) e.password = 'Too weak. Mix case, numbers or symbols.';

  if (!f.confirm) e.confirm = 'Confirm your password.';
  else if (f.confirm !== f.password) e.confirm = 'Passwords do not match.';

  return e;
}
