import Layout from '@/components/Layout';
import { useUser } from '@auth0/nextjs-auth0/client';
import Head from 'next/head';
import CreateQuote from '@/components/Thoughts/CreateQuote';
import { useRouter } from 'next/router';

export const siteTitle = 'Create Quotes | Minutes';

export default function CreateQuotes() {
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
          content="Create Quotes Page for Minutes Website | Brigham Young University - Idaho"
        ></meta>
      </Head>
      <div>
        <CreateQuote />
      </div>
    </Layout>
  );
}