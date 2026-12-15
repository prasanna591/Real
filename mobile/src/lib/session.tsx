import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import type { CustomerUser } from '@/types/api';

const USER_KEY = 'session.user';
const TOKEN_KEY = 'session.access_token';

interface SessionContextValue {
  user: CustomerUser | null;
  accessToken: string | null;
  isLoading: boolean;
  signIn: (user: CustomerUser, accessToken?: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CustomerUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    AsyncStorage.multiGet([USER_KEY, TOKEN_KEY])
      .then((pairs) => {
        const userRaw = pairs[0][1];
        const tokenRaw = pairs[1][1];
        if (userRaw) {
          try {
            setUser(JSON.parse(userRaw) as CustomerUser);
          } catch {}
        }
        if (tokenRaw) {
          setAccessToken(tokenRaw);
        }
      })
      .finally(() => setIsLoading(false));
  }, []);

  const signIn = useCallback(async (nextUser: CustomerUser, nextToken?: string) => {
    setUser(nextUser);
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    if (nextToken) {
      setAccessToken(nextToken);
      await AsyncStorage.setItem(TOKEN_KEY, nextToken);
    }
  }, []);

  const signOut = useCallback(async () => {
    setUser(null);
    setAccessToken(null);
    await AsyncStorage.removeItem(USER_KEY);
    await AsyncStorage.removeItem(TOKEN_KEY);
  }, []);

  const value = useMemo(
    () => ({ user, accessToken, isLoading, signIn, signOut }),
    [user, accessToken, isLoading, signIn, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error('useSession must be used within a SessionProvider');
  }
  return context;
}
