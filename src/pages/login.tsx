import type { GetServerSideProps } from 'next';
import AuthScreen, {
  type AuthMode,
  type AuthScreenProps,
} from '@/components/minutes/AuthScreen';
import {
  authConfigured,
  emailConfigured,
  emailMode,
  safeReturnTo,
} from '@/lib/auth/config';
export default function Login(props: AuthScreenProps) {
  return <AuthScreen key={props.mode + props.token} {...props} />;
}
export const getServerSideProps: GetServerSideProps<AuthScreenProps> = async ({
  query,
  res,
}) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const mode: AuthMode = [
    'signin',
    'signup',
    'forgot',
    'reset',
    'verify',
  ].includes(String(query.mode))
    ? (query.mode as AuthMode)
    : 'signin';
  return {
    props: {
      available: authConfigured(),
      localEmail: emailMode() === 'local' && emailConfigured(),
      mode,
      returnTo: safeReturnTo(query.returnTo),
      token: typeof query.token === 'string' ? query.token : '',
      verified: query.verified === '1',
      invalidToken: !!query.error,
    },
  };
};
