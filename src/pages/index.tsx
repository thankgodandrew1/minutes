// pages/index.tsx
import AccountLayout from '@/components/AccountLayout';
import { useUser } from '@auth0/nextjs-auth0/client';
import Head from 'next/head';
import FrontPage from '@/components/frontPage';
import { useRouter } from 'next/router';
import LoadingSpinner from '@/components/LoadingSpinner';

export const siteTitle = 'Create Account | Minutes';

export default function MinutesFrontPage() {
  const { user, isLoading } = useUser();

  const router = useRouter();

  if (isLoading) {
    return (
      <div>
        <LoadingSpinner isLoading={isLoading} />
      </div>
    );
  }

  if (!user) {
    router.push('login');
    return null;
  }
  return (
    <AccountLayout>
      <Head>
        <title>{siteTitle}</title>
        <meta
          name="description"
          content="Capture moment that matter to you Minutes Website | Brigham Young University - Idaho"
        ></meta>
      </Head>
      <div className="">
        <FrontPage />
      </div>
    </AccountLayout>
  );
}
