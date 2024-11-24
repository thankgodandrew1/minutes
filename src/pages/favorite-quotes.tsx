import React from 'react';
import FavoriteQuotes from '@/components/Individual/Thoughts/FavoriteQuotes';
import Layout from '@/components/Layout';
import { useUser } from '@auth0/nextjs-auth0/client';
import Head from 'next/head';
import { useRouter } from 'next/router';
import LoadingSpinner from '@/components/LoadingSpinner';
import withAccountCheck from '@/components/withAccountCheck';

const siteTitle = 'Favorite Quotes | Minutes';

export function FavoriteQuotesPage() {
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
    <Layout>
      <Head>
        <title>{siteTitle}</title>
        <meta
          name="description"
          content="Favorite Quotes Page for Minutes Website | Brigham Young University - Idaho"
        />
      </Head>
      <div>
        <FavoriteQuotes />
      </div>
    </Layout>
  );
}

export default withAccountCheck(FavoriteQuotesPage);
