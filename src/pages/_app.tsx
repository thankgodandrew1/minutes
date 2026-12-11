import '@/styles/globals.css';
import '@/styles/minutes.css';
import { useEffect } from 'react';
import Head from 'next/head';
import type { AppProps } from 'next/app';
import { useRouter } from 'next/router';
import { UserProvider } from '@/lib/auth/client';
import { AccountStatusProvider } from '@/context/AccountStatusContext';
import { applyTheme, THEME_KEY } from '@/lib/minutes/theme';
import { LOCAL_PREF_EVENT } from '@/components/minutes/localPrefs';

export default function App({ Component, pageProps }: AppProps) {
  const router = useRouter();
  // Keep the theme in step with the device setting, the Display choice, and other open tabs.
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => applyTheme();
    const choice = (event: Event) => {
      if (event instanceof CustomEvent && event.detail === THEME_KEY) apply();
    };
    const otherTab = (event: StorageEvent) => {
      if (event.key === THEME_KEY) apply();
    };
    apply();
    media.addEventListener('change', apply);
    window.addEventListener(LOCAL_PREF_EVENT, choice);
    window.addEventListener('storage', otherTab);
    return () => {
      media.removeEventListener('change', apply);
      window.removeEventListener(LOCAL_PREF_EVENT, choice);
      window.removeEventListener('storage', otherTab);
    };
  }, []);
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    const replay = () =>
      navigator.serviceWorker.ready
        .then((registration) =>
          registration.active?.postMessage({ type: 'REPLAY_SAVES' })
        )
        .catch(() => undefined);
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
    router.pathname === '/operator' ||
    router.pathname === '/support' ||
    router.pathname === '/support/guest';

  return (
    <UserProvider>
      <Head>
        <link rel="manifest" href="/site.webmanifest" />
        <meta name="theme-color" content="#7052ce" />
      </Head>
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
