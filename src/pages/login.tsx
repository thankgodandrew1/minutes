import React from 'react';
import Head from 'next/head';
import AuthCard from '@/components/AuthCard';
import Layout from '@/components/Layout';
import { useUser } from '@auth0/nextjs-auth0/client';
import { FaSignInAlt, FaUserPlus } from 'react-icons/fa';

export const siteTitle = 'Login | Minutes';

const LoginPage: React.FC = () => {
  const { user } = useUser();

  // Use the environment variables to construct the sign-up URL
  const auth0IssuerBaseUrl = process.env.AUTH0_ISSUER_BASE_URL;
  const auth0ClientId = process.env.AUTH0_CLIENT_ID;
  const auth0CallbackUrl = process.env.AUTH0_BASE_URL + '/api/auth/callback';

  const signupLink = `${auth0IssuerBaseUrl}/authorize?response_type=code&client_id=${auth0ClientId}&redirect_uri=${auth0CallbackUrl}&scope=openid%20profile%20email&screen_hint=signup`;

  return (
    <Layout>
      <Head>
        <title>{siteTitle}</title>
        <meta name="description" content="Login page for Minutes application" />
        <meta name="viewport" content="initial-scale=1.0, width=device-width" />
      </Head>
      <div className="flex flex-col items-center justify-center min-h-screen py-2 bg-gray-100">
        <h1 className="text-4xl font-bold mb-2 font-heading">
          Welcome to Minutes
        </h1>
        <p className="mb-7 font-body text-[17px]">
          We Capture Moments that Matters to You!
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 font-heading w-full max-w-4xl">
          {user ? (
            <>
              <p className="text-lg font-body">Hello, {user.name}</p>
              <a
                href="/api/auth/logout"
                className="text-lg font-body text-blue-500 hover:underline"
              >
                Logout
              </a>
            </>
          ) : (
            <>
              <AuthCard
                title="Login"
                description="Log in to your account to access and share your moments."
                link="/api/auth/login"
                icon={<FaSignInAlt size={40} className="text-blue-500" />}
              />
              <AuthCard
                title="Sign Up"
                description="Create a new account to start capturing your moments."
                link={signupLink}
                icon={<FaUserPlus size={40} className="text-green-500" />}
              />
            </>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default LoginPage;
