import { useUser } from '@auth0/nextjs-auth0/client';
import React, { useEffect, useState } from 'react';
import OrganizationAccountForm from '@/components/OrganizationAccountForm';
import { useRouter } from 'next/router';
import LoadingSpinner from '@/components/LoadingSpinner';
import Head from 'next/head';
import axios from 'axios';

export const siteTitle = 'Organization Account Page | Minutes';

export default function OrganizationAccountPage() {
  const { user, isLoading } = useUser();
  const router = useRouter();
  const [loadingStatus, setLoadingStatus] = useState(true);

  useEffect(() => {
    const checkOrganizationAccount = async () => {
      if (user) {
        try {
          const response = await axios.get('/api/account-status');
          if (response.data.organization) {
            router.push('/organization');
          } else {
            setLoadingStatus(false);
          }
        } catch (error) {
          console.error('Error checking organization account status:', error);
          setLoadingStatus(false);
        }
      } else if (!isLoading && !user) {
        // If user is not logged in, redirect to the login page
        router.push('login');
      }
    };

    checkOrganizationAccount();
  }, [user, isLoading, router]);

  if (isLoading || loadingStatus) {
    return (
      <div>
        <LoadingSpinner isLoading={isLoading || loadingStatus} />
      </div>
    );
  }

  return (
    <>
      <Head>
        <title>{siteTitle}</title>
        <meta
          name="description"
          content="Create an Organization account and manage your team's moments | Minutes Website"
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Lato:ital,wght@0,100;0,300;0,400;0,700;0,900;1,100;1,300;1,400;1,700;1,900&family=Montserrat:ital,wght@0,100..900;1,100..900&family=Roboto:ital,wght@0,100;0,300;0,400;0,500;0,700;0,900;1,100;1,300;1,400;1,500;1,700;1,900&display=swap"
          rel="stylesheet"
        />
      </Head>
      <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-r from-blue-500 to-blue-800 p-5 font-body">
        <h1 className="text-5xl font-extrabold mb-8 text-white tracking-widest animate-bounce font-heading custom-shadow">
          Minutes
        </h1>
        <div className="w-full max-w-2xl p-6 bg-gray-900 shadow-2xl rounded-2xl text-white">
          <h2 className="text-3xl font-bold mb-6 text-center font-heading">
            Create Organization Account
          </h2>
          <OrganizationAccountForm />
        </div>
      </div>
    </>
  );
}
