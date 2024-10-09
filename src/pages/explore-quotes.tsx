import React from 'react';
import ExploreQuotes from '@/components/Thoughts/ExploreQuotes';
import Layout from '@/components/Layout';
import { useUser } from '@auth0/nextjs-auth0/client';
import Head from 'next/head';
import { useRouter } from 'next/router';

const siteTitle = 'Explore Quotes | Minutes';

const ExploreQuotesPage = () => {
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
        <meta name="description" content="Explore quotes shared by others. Minutes Website | Brigham Young University - Idaho" />
      </Head>
      <div>
        <ExploreQuotes />
      </div>
    </Layout>
  );
};

export default ExploreQuotesPage;
