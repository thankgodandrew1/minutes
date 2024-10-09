// import '@fortawesome/fontawesome-free/css/all.min.css';
// import React, { useState, useEffect } from 'react';
import Layout from '@/components/Layout';
import { useUser } from '@auth0/nextjs-auth0/client';
import Head from 'next/head';

export const siteTitle = 'Home | Minutes';

export default function Home() {
  const { user, isLoading, error } = useUser();
  return (
    <Layout>
      <Head>
        <title>{siteTitle}</title>
        <meta
          name="description"
          content="Home Page for Minutes Website | Brigham Young University - Idaho"
        ></meta>
        <meta name="viewport" content="..."></meta>
      </Head>
      {user ? (
        <>
          <p className='font-body'>{user.name}</p>
          <a href="/api/auth/logout" className='font-body'>Logout</a>
        </>
      ) : (
        <a href="/api/auth/login" className='font-body'>Login</a>
      )}
    </Layout>
  );
}
