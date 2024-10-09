import React from 'react';
import FavoriteQuotes from '@/components/Thoughts/FavoriteQuotes';
import Layout from '@/components/Layout';
import { useUser } from '@auth0/nextjs-auth0/client';
import Head from 'next/head';
import { useRouter } from 'next/router';

const siteTitle = 'Favorite Quotes | Minutes';

const FavoriteQuotesPage = () => {
  const { user, isLoading } = useUser();
  const router = useRouter();

  if (isLoading) {
    return <div>Loading...</div>;
  }

  if (!user) {
    router.push('/');
    return null; 
  }

  return (
    <Layout>
      <Head>
        <title>{siteTitle}</title>
        <meta name="description" content="Favorite Quotes Page for Minutes Website | Brigham Young University - Idaho" />
      </Head>
      <div>
        <FavoriteQuotes />
      </div>
    </Layout>
  );
};

export default FavoriteQuotesPage;
