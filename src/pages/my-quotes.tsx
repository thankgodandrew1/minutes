import Layout from '@/components/Layout';
import { useUser } from '@auth0/nextjs-auth0/client';
import Head from 'next/head';
import MyQuotes from '@/components/Individual/Thoughts/MyQuotes';
import { useRouter } from 'next/router';
import LoadingSpinner from '@/components/LoadingSpinner';
import withAccountCheck from '@/components/withAccountCheck';

export const siteTitle = 'My Quotes | Minutes';

export function MyQuotesPage() {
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
          content="My Quotes Page for Minutes Website | Brigham Young University - Idaho"
        ></meta>
      </Head>
      <div>
        <MyQuotes />
      </div>
    </Layout>
  );
}

export default withAccountCheck(MyQuotesPage);
