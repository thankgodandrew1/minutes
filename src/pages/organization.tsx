// import '@fortawesome/fontawesome-free/css/all.min.css';
// import React, { useState, useEffect } from 'react';
import Layout from '@/components/Layout';
import { useUser } from '@auth0/nextjs-auth0/client';
import Head from 'next/head';
import { useRouter } from 'next/router';
import LoadingSpinner from '@/components/LoadingSpinner';
import withAccountCheck from '@/components/withAccountCheck';

export const siteTitle = 'Organization Home | Minutes';

export function OrganizationHome() {
  const { user, isLoading, error } = useUser();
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
          content="Home Page for Organization Accounts | Minutes Website"
        ></meta>
        <meta name="viewport" content="..."></meta>
      </Head>
      <h2>Welcome to Your Organization's Home Page!</h2>
      {/* {user ? (
        <>
          <p className='font-body'>{user.name}</p>
          <a href="/api/auth/logout" className='font-body'>Logout</a>
        </>
      ) : (
        <a href="/api/auth/login" className='font-body'>Login</a>
      )} */}
    </Layout>
  );
}

export default withAccountCheck(OrganizationHome);
