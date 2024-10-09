import Layout from '@/components/Layout';
import React from 'react';
import Head from 'next/head';
import EntryCreation from '@/components/PJournal/EntryCreation';
import { useState } from 'react';
import EntryList from '@/components/PJournal/EntryList';
import SetGoals from '@/components/PJournal/SetGoals';
import GoalsList from '@/components/PJournal/GoalsList';
import GoalProgressTracker from '@/components/PJournal/GoalProgressTracker';
import Navigation from '@/components/PJournal/Navigation';
import { useUser } from '@auth0/nextjs-auth0/client';
import { useRouter } from 'next/router';

export const siteTitle = 'Personal Journal | Minutes';

export default function Journal() {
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
    return <div>Loading...</div>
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
          content="User Personal Journal/Goal Creation Page | Minutes Website"
        />
        {/* <meta name='viewport' content='...' /> */}
      </Head>

      <div className="p-2">
        <Navigation goToComponent={goToComponent} />
        {renderComponent()}
      </div>
    </Layout>
  );
}
