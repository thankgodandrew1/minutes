import Layout from '@/components/Layout';
import { useUser } from '@auth0/nextjs-auth0/client';
import Head from 'next/head';
// import { use } from 'react';
import Dashboard from '@/components/Individual/Thoughts/Dashboard';
import { useRouter } from 'next/router';
import LoadingSpinner from '@/components/LoadingSpinner';
import withAccountCheck from '@/components/withAccountCheck';

export const siteTitle = 'Thoughts | Minutes';

export function QuotesDashboard() {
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
          content="Inspirational Thoughts User Dashboard for Minutes Website | Brigham Young University - Idaho"
        ></meta>
      </Head>
      <div className="">
        <Dashboard />
      </div>
    </Layout>
  );
}

export default withAccountCheck(QuotesDashboard);
