import type { GetServerSideProps } from 'next';
import { getSession } from '@/lib/auth/server';
import MinutesApp from '@/components/minutes/MinutesApp';
import { authConfigured } from '@/lib/minutes/server';

export interface MinutesPageProps {
  user: { id: string; name: string; email: string } | null;
  authAvailable: boolean;
}
export default function Home(props: MinutesPageProps) {
  return <MinutesApp {...props} />;
}
export const getServerSideProps: GetServerSideProps<MinutesPageProps> = async ({
  req,
  res,
}) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const authAvailable = authConfigured();
  if (!authAvailable) return { props: { user: null, authAvailable } };
  const session = await getSession(req, res);
  return {
    props: {
      authAvailable,
      user: session?.user?.sub
        ? {
            id: String(session.user.sub),
            name: String(session.user.name || 'Member'),
            email: String(session.user.email || ''),
          }
        : null,
    },
  };
};
