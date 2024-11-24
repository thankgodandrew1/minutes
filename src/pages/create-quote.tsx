import Layout from '@/components/Layout';
import { useUser } from '@auth0/nextjs-auth0/client';
import Head from 'next/head';
import CreateQuote from '@/components/Individual/Thoughts/CreateQuote';
import { useRouter } from 'next/router';
import LoadingSpinner from '@/components/LoadingSpinner';
import withAccountCheck from '@/components/withAccountCheck';

export const siteTitle = 'Create Quotes | Minutes';

export function CreateQuotes() {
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
          content="Create Quotes Page for Minutes Website | Brigham Young University - Idaho"
        ></meta>
      </Head>
      <div>
        <CreateQuote />
      </div>
    </Layout>
  );
}

export default withAccountCheck(CreateQuotes);
