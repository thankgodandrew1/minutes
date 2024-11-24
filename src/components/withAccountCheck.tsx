// src/components/withAccountCheck.tsx
import { useEffect, ComponentType } from 'react';
import { useRouter } from 'next/router';
import { useAccountStatus } from '@/context/AccountStatusContext';
import LoadingSpinner from './LoadingSpinner';

const withAccountCheck = <P extends object>(
  WrappedComponent: ComponentType<P>
) => {
  return function AccountCheck(props: P) {
    const {
      hasIndividualAccount,
      hasOrganizationAccount,
      hasFamilyAccount,
      loading,
    } = useAccountStatus();
    const router = useRouter();

    useEffect(() => {
      if (!loading) {
        if (
          !hasIndividualAccount &&
          !hasOrganizationAccount &&
          !hasFamilyAccount
        ) {
          router.push('/');
        }
      }
    }, [
      hasIndividualAccount,
      hasOrganizationAccount,
      hasFamilyAccount,
      loading,
      router,
    ]);

    // While loading account status, render a placeholder
    if (loading) {
      return (
        <div className="flex justify-center items-center h-screen">
          <LoadingSpinner isLoading={loading} />
        </div>
      );
    }

    // If no account, content is blocked before redirection
    if (!hasIndividualAccount && !hasOrganizationAccount && !hasFamilyAccount) {
      return null; // Avoid rendering the actual page
    }

    return <WrappedComponent {...props} />;
  };
};

export default withAccountCheck;
