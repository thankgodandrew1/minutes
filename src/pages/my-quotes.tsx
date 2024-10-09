import Layout from '@/components/Layout';
import { useUser } from '@auth0/nextjs-auth0/client';
import Head from 'next/head';
import MyQuotes from '@/components/Thoughts/MyQuotes';
import { useRouter } from 'next/router';

export const siteTitle = 'My Quotes | Minutes';

export default function MyQuotesPage() {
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
          content="My Quotes Page for Minutes Website | Brigham Young University - Idaho"
        ></meta>
      </Head>
      <div>
        <MyQuotes />
      </div>
    </Layout>
  );
}