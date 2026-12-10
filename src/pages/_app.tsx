import '@/styles/globals.css';
import '@/styles/minutes.css';
import { useEffect } from 'react';
import Head from 'next/head';
import type { AppProps } from 'next/app';
import { useRouter } from 'next/router';
import { UserProvider } from '@/lib/auth/client';
import { AccountStatusProvider } from '@/context/AccountStatusContext';

export default function App({ Component, pageProps }: AppProps) {
  const router = useRouter();
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    const replay = () => navigator.serviceWorker.ready.then((registration) => registration.active?.postMessage({ type: 'REPLAY_SAVES' })).catch(() => undefined);
    window.addEventListener('online', replay);
    replay();
    return () => window.removeEventListener('online', replay);
  }, []);

  const isPublicPage =
    ['/login', '/logout', '/', '/404', '/_error', '/dev/inbox'].includes(
      router.pathname
    ) ||
    router.pathname.startsWith('/public/') ||
    router.pathname.startsWith('/invite/') ||
    router.pathname.startsWith('/verify/') ||
    router.pathname === '/seal-key' ||
    router.pathname === '/offline' ||
    router.pathname === '/operator';

  return (
    <UserProvider>
      <Head><link rel="manifest" href="/site.webmanifest" /><meta name="theme-color" content="#7052ce" /></Head>
      {isPublicPage ? (
        <Component {...pageProps} />
      ) : (
        <AccountStatusProvider>
          <Component {...pageProps} />
        </AccountStatusProvider>
      )}
    </UserProvider>
  );
}
