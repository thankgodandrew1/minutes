import type { ReactNode } from 'react';
import { createAuthClient } from 'better-auth/react';
export const authClient = createAuthClient();
// Compatibility for legacy journal and quote views during the pilot migration.
export function useUser() {
  const { data, isPending, error } = authClient.useSession();
  return {
    user: data?.user
      ? {
          ...data.user,
          sub: data.user.id,
          email_verified: data.user.emailVerified,
          picture: data.user.image || undefined,
        }
      : undefined,
    isLoading: isPending,
    error,
  };
}
export function UserProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
