import { apiProvider } from './emailApi';

export function appOrigin() {
  return new URL(process.env.APP_BASE_URL || 'http://localhost:3000').origin;
}
export function emailMode() {
  return process.env.AUTH_EMAIL_MODE || 'smtp';
}
export function emailConfigured() {
  if (emailMode() === 'local')
    return (
      process.env.NODE_ENV !== 'production' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(
        new URL(appOrigin()).hostname
      )
    );
  // HTTPS email APIs work where SMTP ports are blocked (for example Render's free tier).
  if (emailMode() === 'api') return !!apiProvider() && !!process.env.EMAIL_API_KEY && !!process.env.EMAIL_FROM;
  return !!process.env.SMTP_HOST && !!process.env.EMAIL_FROM;
}
export function authConfigured() {
  if (
    process.env.NODE_ENV === 'production' &&
    !appOrigin().startsWith('https://')
  )
    return false;
  return (
    !!process.env.MONGODB_URI &&
    !!process.env.DATABASE_NAME &&
    (process.env.AUTH_SECRET?.length || 0) >= 32 &&
    emailConfigured()
  );
}
export function safeReturnTo(value: unknown) {
  if (
    typeof value !== 'string' ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    /[\\\r\n]/.test(value)
  )
    return '/';
  try {
    const url = new URL(value, 'https://minutes.invalid');
    return url.origin === 'https://minutes.invalid'
      ? url.pathname + url.search + url.hash
      : '/';
  } catch {
    return '/';
  }
}
