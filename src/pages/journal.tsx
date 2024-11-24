import Layout from '@/components/Layout';
// import React, { useEffect } from 'react';
import Head from 'next/head';
import { useState } from 'react';
import Navigation from '@/components/Individual/PJournal/Navigation';
import { useUser } from '@auth0/nextjs-auth0/client';
import { useRouter } from 'next/router';
import dynamic from 'next/dynamic';
import LoadingSpinner from '@/components/LoadingSpinner';
import withAccountCheck from '@/components/withAccountCheck';

// dynamic import of components that use 'document' to avoid server side rendering (ssr)
const EntryCreation = dynamic(
  () => import('@/components/Individual/PJournal/EntryCreation'),
  { ssr: false }
);
const EntryList = dynamic(
  () => import('@/components/Individual/PJournal/EntryList'),
  { ssr: false }
);
const SetGoals = dynamic(
  () => import('@/components/Individual/PJournal/SetGoals'),
  { ssr: false }
);
const GoalsList = dynamic(
  () => import('@/components/Individual/PJournal/GoalsList'),
  { ssr: false }
);
const GoalProgressTracker = dynamic(
  () => import('@/components/Individual/PJournal/GoalProgressTracker'),
  { ssr: false }
);

export const siteTitle = 'Personal Journal | Minutes';

export function Journal() {
  const { user, isLoading } = useUser();
  const router = useRouter();
  const [currentComponent, setCurrentComponent] = useState('EntryCreation');

  const renderComponent = () => {
    switch (currentComponent) {
      case 'EntryCreation':
        return <EntryCreation />;
      case 'EntryList':
        return <EntryList />;
      case 'SetGoals':
        return <SetGoals />;
      case 'GoalsList':
        return <GoalsList />;
      case 'GoalProgressTracker':
        return <GoalProgressTracker />;
      default:
        return null;
    }
  };

  const goToComponent = (componentName: string) => {
    setCurrentComponent(componentName);
  };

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
          content="User Personal Journal/Goal Creation Page | Minutes Website"
        />
        <meta name="viewport" content="initial-scale=1.0, width=device-width" />
      </Head>

      <div className="p-2">
        <Navigation goToComponent={goToComponent} />
        {renderComponent()}
      </div>
    </Layout>
  );
}

export default withAccountCheck(Journal);
