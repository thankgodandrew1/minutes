import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from 'react';
import axios from 'axios';
import { useUser } from '@/lib/auth/client';
import { useRouter } from 'next/router';
import LoadingSpinner from '@/components/LoadingSpinner';

interface AccountStatusContextProps {
  hasIndividualAccount: boolean;
  hasOrganizationAccount: boolean;
  hasFamilyAccount: boolean;
  loading: boolean;
  refreshAccountStatus: () => Promise<void>;
}

const AccountStatusContext = createContext<AccountStatusContextProps>({
  hasIndividualAccount: false,
  hasOrganizationAccount: false,
  hasFamilyAccount: false,
  loading: true,
  refreshAccountStatus: async () => {},
});

export const AccountStatusProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const { user, isLoading } = useUser();
  const router = useRouter();
  const [accountStatus, setAccountStatus] = useState<AccountStatusContextProps>(
    {
      hasIndividualAccount: false,
      hasOrganizationAccount: false,
      hasFamilyAccount: false,
      loading: true,
      refreshAccountStatus: async () => {},
    }
  );

  const CACHE_KEY = `accountStatusCache:${user?.sub || 'anonymous'}`;
  const CACHE_TIMESTAMP_KEY = `accountStatusCacheTimestamp:${user?.sub || 'anonymous'}`;
  const CACHE_TTL = 10 * 60 * 1000; // 10 minutes

  const fetchAccountStatus = async () => {
    try {
      const response = await axios.get('/api/account-status');
      const statusData = {
        hasIndividualAccount: response.data.individual,
        hasOrganizationAccount: response.data.organization,
        hasFamilyAccount: response.data.family,
        loading: false,
      };

      // Update state and cache
      setAccountStatus((prevState) => ({
        ...prevState,
        ...statusData,
      }));
      localStorage.setItem(CACHE_KEY, JSON.stringify(statusData));
      localStorage.setItem(CACHE_TIMESTAMP_KEY, Date.now().toString());
    } catch (error) {
      console.error('Error fetching account status:', error);
      setAccountStatus((prevState) => ({
        ...prevState,
        loading: false,
      }));
    }
  };

  useEffect(() => {
    const initializeAccountStatus = async () => {
      const cachedData = localStorage.getItem(CACHE_KEY);
      const cachedTimestamp = localStorage.getItem(CACHE_TIMESTAMP_KEY);

      if (
        cachedData &&
        cachedTimestamp &&
        Date.now() - parseInt(cachedTimestamp) < CACHE_TTL
      ) {
        setAccountStatus({
          ...JSON.parse(cachedData),
          loading: false,
          refreshAccountStatus: fetchAccountStatus,
        });
      } else if (user) {
        await fetchAccountStatus();
      } else if (!isLoading && !user) {
        router.push('/login');
      }
    };

    initializeAccountStatus();
  }, [user, isLoading, router]);

  if (isLoading || accountStatus.loading) {
    return <LoadingSpinner isLoading={isLoading || accountStatus.loading} />;
  }

  return (
    <AccountStatusContext.Provider
      value={{
        ...accountStatus,
        refreshAccountStatus: fetchAccountStatus,
      }}
    >
      {children}
    </AccountStatusContext.Provider>
  );
};

export const useAccountStatus = () => useContext(AccountStatusContext);
