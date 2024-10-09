import Layout from '@/components/Layout';
import { useUser } from '@auth0/nextjs-auth0/client';
import Head from 'next/head';
// import { use } from 'react';
import Dashboard from '@/components/Thoughts/Dashboard';
import { useRouter } from 'next/router';

export const siteTitle = 'Thoughts | Minutes';

export default function QuotesDashboard() {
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
        <meta
          name="description"
          content="Inspirational Thoughts User Dashboard for Minutes Website | Brigham Young University - Idaho"
        ></meta>
      </Head>
      <div className=''>
      <Dashboard />
      </div>
    </Layout>
  );
}
