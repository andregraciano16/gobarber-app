import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import api from '../services/api';

// Chaves mantidas idênticas à versão anterior (inclusive o typo em
// '@GoBarder:token') para preservar sessões já salvas no dispositivo.
export const TOKEN_KEY = '@GoBarder:token';
export const USER_KEY = '@GoBarber:user';

export interface User {
  id: string;
  name: string;
  email: string;
  avatar_url: string;
}

interface SignInCredentials {
  email: string;
  password: string;
}

interface AuthState {
  token: string;
  user: User;
}

interface AuthContextData {
  user: User | undefined;
  signIn(credentials: SignInCredentials): Promise<void>;
  signOut(): Promise<void>;
  loading: boolean;
}

const AuthContext = createContext<AuthContextData | undefined>(undefined);

function setAuthorizationHeader(token: string | undefined): void {
  if (token) {
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common.Authorization;
  }
}

const AuthProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [data, setData] = useState<AuthState | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadStorageData(): Promise<void> {
      try {
        const [[, token], [, user]] = await AsyncStorage.multiGet([
          TOKEN_KEY,
          USER_KEY,
        ]);

        if (token && user) {
          const parsedUser = JSON.parse(user) as User;

          setAuthorizationHeader(token);
          setData({ token, user: parsedUser });
        }
      } catch {
        // Dados corrompidos no storage: limpa e segue deslogado.
        await AsyncStorage.multiRemove([TOKEN_KEY, USER_KEY]).catch(() => undefined);
        setAuthorizationHeader(undefined);
        setData(undefined);
      } finally {
        setLoading(false);
      }
    }

    loadStorageData();
  }, []);

  const signIn = useCallback(
    async ({ email, password }: SignInCredentials) => {
      const response = await api.post<AuthState>('sessions', {
        email,
        password,
      });

      const { token, user } = response.data;

      await AsyncStorage.multiSet([
        [TOKEN_KEY, token],
        [USER_KEY, JSON.stringify(user)],
      ]);

      setAuthorizationHeader(token);
      setData({ token, user });
    },
    [],
  );

  const signOut = useCallback(async () => {
    await AsyncStorage.multiRemove([TOKEN_KEY, USER_KEY]);

    setAuthorizationHeader(undefined);
    setData(undefined);
  }, []);

  const value = useMemo(
    () => ({ user: data?.user, signIn, signOut, loading }),
    [data, signIn, signOut, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

function useAuth(): AuthContextData {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }

  return context;
}

export { AuthProvider, useAuth };
