import '@/styles/globals.css';
import '@/styles/minutes.css';
import type { AppProps } from 'next/app';
import { useRouter } from 'next/router';
import { UserProvider } from '@/lib/auth/client';
import { AccountStatusProvider } from '@/context/AccountStatusContext';

export default function App({ Component, pageProps }: AppProps) {
  const router = useRouter();

  const isPublicPage =
    ['/login', '/logout', '/', '/404', '/_error', '/dev/inbox'].includes(
      router.pathname
    ) ||
    router.pathname.startsWith('/public/') ||
    router.pathname.startsWith('/invite/');

  return (
    <UserProvider>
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
