import '@/styles/globals.css';
import type { AppProps } from 'next/app';
import { useRouter } from 'next/router';
import { UserProvider } from '@auth0/nextjs-auth0/client';
import { AccountStatusProvider } from '@/context/AccountStatusContext';

export default function App({ Component, pageProps }: AppProps) {
  const router = useRouter();

  // Define public pages where AccountStatusProvider is not required
  const isPublicPage = ['/login'].includes(router.pathname);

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
