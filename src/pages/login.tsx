import React from 'react';
import Head from 'next/head';
import AuthCard from '@/components/AuthCard';
import Layout from '@/components/Layout';
import { useUser } from '@auth0/nextjs-auth0/client';
import { FaSignInAlt, FaUserPlus } from 'react-icons/fa';

export const siteTitle = 'Login | Minutes';

const LoginPage: React.FC = () => {
  const { user } = useUser();

  return (
    <Layout>
      <Head>
        <title>{siteTitle}</title>
        <meta name="description" content="Login page for Minutes application" />
        <meta name="viewport" content="initial-scale=1.0, width=device-width" />
      </Head>
      <div className="flex flex-col items-center justify-center min-h-screen py-2 bg-gray-100 ">
        <h1 className="text-4xl font-bold mb-8 font-heading">Welcome to Minutes</h1>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 font-heading w-full max-w-4xl">
          {user ? (
            <>
              <p className="text-lg font-body">Hello, {user.name}</p>
              <a href="/api/auth/logout" className="text-lg font-body text-blue-500 hover:underline">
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
                link="https://dev-1odlj6ww68mbzbi5.us.auth0.com/u/signup?state=hKFo2SBsbkVta0dnVk9BSVE5TXItb0tWaHhQdlU3d1NPT2VSS6Fur3VuaXZlcnNhbC1sb2dpbqN0aWTZIFBfMHpoejRkenF3VnFuWXJVY3lsUHJ3V3BtS2ZLeHR6o2NpZNkgOGRReWJNZXpabkcxY1phU1k3RFlZd0I0S3kxcDdMWkc"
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
