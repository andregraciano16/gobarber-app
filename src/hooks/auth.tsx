import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Alert } from 'react-native';
import { isAxiosError, type InternalAxiosRequestConfig } from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

import api, { isUnauthorized } from '../services/api';

// Chaves mantidas idênticas à versão anterior (inclusive o typo em
// '@GoBarder:token') para preservar sessões já salvas no dispositivo.
export const TOKEN_KEY = '@GoBarder:token';
export const USER_KEY = '@GoBarber:user';

export interface User {
  id: string;
  name: string;
  email: string;
  avatar_url: string | null;
}

interface SignInCredentials {
  email: string;
  password: string;
}

interface AuthState {
  token: string;
  user: User;
}

// PUT /profile devolve `token` só quando a senha foi trocada.
export type UpdatedUser = User & { token?: string };

interface PasswordChange {
  // Como updateUser, mas ignora a resposta se a sessão já não for a mesma.
  save(data: UpdatedUser): Promise<void>;
  // Sempre chamar ao fim da troca, com sucesso ou erro.
  finish(): void;
}

interface AccountDeletion {
  // Encerra a sessão em que a exclusão começou; ignora se já for outra.
  signOut(): Promise<void>;
  // Sempre chamar ao fim, com sucesso ou erro.
  finish(): void;
}

interface AuthContextData {
  user: User | undefined;
  signIn(credentials: SignInCredentials): Promise<void>;
  signOut(): Promise<void>;
  updateUser(data: UpdatedUser): Promise<void>;
  startPasswordChange(): PasswordChange;
  startAccountDeletion(): AccountDeletion;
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

function isSignInRequest(config: InternalAxiosRequestConfig): boolean {
  return (
    config.method?.toLowerCase() === 'post' &&
    /^\/?sessions\/?$/.test(config.url ?? '')
  );
}

const AuthProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [data, setData] = useState<AuthState | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  // Sessão vigente, lida fora do ciclo de render (interceptor e updateUser).
  const sessionRef = useRef<AuthState | undefined>(undefined);
  // Gravações em fila: uma escrita antiga nunca termina depois de uma mais nova.
  const storageQueueRef = useRef<Promise<void>>(Promise.resolve());

  // Trocas de senha em andamento e o token que levou 401 durante elas.
  const passwordChangesRef = useRef(0);
  const deferredTokenRef = useRef<string | undefined>(undefined);

  const applySession = useCallback((session: AuthState | undefined) => {
    sessionRef.current = session;
    setAuthorizationHeader(session?.token);
    setData(session);
  }, []);

  const enqueueStorage = useCallback((write: () => Promise<void>) => {
    const result = storageQueueRef.current.then(write);
    storageQueueRef.current = result.catch(() => undefined);

    return result;
  }, []);

  const signOut = useCallback(async () => {
    // A memória é limpa antes do storage para que respostas simultâneas já
    // encontrem a sessão encerrada.
    applySession(undefined);

    const remove = () =>
      enqueueStorage(() => AsyncStorage.multiRemove([TOKEN_KEY, USER_KEY]));

    // Se a limpeza falhar, a sessão voltaria ao reabrir o app: tenta de novo e,
    // persistindo a falha, rejeita para quem chamou avisar a pessoa.
    try {
      await remove();
    } catch {
      await remove();
    }
  }, [applySession, enqueueStorage]);

  const expireSession = useCallback(() => {
    signOut().catch(() => undefined);
    Alert.alert('Sessão expirada', 'Faça login novamente.');
  }, [signOut]);

  // Registrado na montagem, antes de a sessão salva ser carregada.
  useEffect(() => {
    const interceptorId = api.interceptors.response.use(
      undefined,
      (error: unknown) => {
        const config = isAxiosError(error) ? error.config : undefined;
        const session = sessionRef.current;

        // O primeiro 401 encerra a sessão; os demais (simultâneos ou de um
        // token antigo) não correspondem mais à sessão vigente.
        if (
          config &&
          session &&
          isUnauthorized(error) &&
          !isSignInRequest(config) &&
          config.headers.get('Authorization') === `Bearer ${session.token}`
        ) {
          // Trocar a senha invalida o token antigo antes de a resposta trazer
          // o novo: a decisão fica para o fim da troca.
          if (passwordChangesRef.current > 0) {
            deferredTokenRef.current = session.token;
          } else {
            expireSession();
          }
        }

        return Promise.reject(error);
      },
    );

    return () => api.interceptors.response.eject(interceptorId);
  }, [expireSession]);

  useEffect(() => {
    async function loadStorageData(): Promise<void> {
      try {
        const [[, token], [, user]] = await AsyncStorage.multiGet([
          TOKEN_KEY,
          USER_KEY,
        ]);

        if (token && user) {
          const parsedUser = JSON.parse(user) as User;

          applySession({ token, user: parsedUser });
        }
      } catch {
        // Dados corrompidos no storage: limpa e segue deslogado.
        await AsyncStorage.multiRemove([TOKEN_KEY, USER_KEY]).catch(() => undefined);
        applySession(undefined);
      } finally {
        setLoading(false);
      }
    }

    loadStorageData();
  }, [applySession]);

  const signIn = useCallback(
    async ({ email, password }: SignInCredentials) => {
      const response = await api.post<AuthState>('sessions', {
        email,
        password,
      });

      const { token, user } = response.data;

      await enqueueStorage(() =>
        AsyncStorage.multiSet([
          [TOKEN_KEY, token],
          [USER_KEY, JSON.stringify(user)],
        ]),
      );

      applySession({ token, user });
    },
    [applySession, enqueueStorage],
  );

  const updateUser = useCallback(
    async ({ token: newToken, ...user }: UpdatedUser) => {
      const session = sessionRef.current;

      // Sem sessão, ou resposta atrasada do usuário de uma sessão anterior.
      if (!session || session.user.id !== user.id) {
        return;
      }

      const token = newToken || session.token;

      applySession({ token, user });

      await enqueueStorage(async () => {
        if (sessionRef.current?.token !== token) {
          return;
        }

        if (token === session.token) {
          await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
        } else {
          await AsyncStorage.multiSet([
            [TOKEN_KEY, token],
            [USER_KEY, JSON.stringify(user)],
          ]);
        }
      });
    },
    [applySession, enqueueStorage],
  );

  const startPasswordChange = useCallback((): PasswordChange => {
    const startToken = sessionRef.current?.token;
    passwordChangesRef.current += 1;

    return {
      save: async data => {
        if (sessionRef.current?.token === startToken) {
          await updateUser(data);
        }
      },
      finish: () => {
        passwordChangesRef.current -= 1;

        if (passwordChangesRef.current > 0) {
          return;
        }

        const deferred = deferredTokenRef.current;
        deferredTokenRef.current = undefined;

        // Token trocado (ou sessão encerrada): aquele 401 já não vale.
        if (deferred && sessionRef.current?.token === deferred) {
          expireSession();
        }
      },
    };
  }, [updateUser, expireSession]);

  // Excluir a conta também derruba o token antes da resposta: o 401 de outra
  // requisição espera o fim, como na troca de senha.
  const startAccountDeletion = useCallback((): AccountDeletion => {
    const startToken = sessionRef.current?.token;
    const { finish } = startPasswordChange();

    return {
      signOut: async () => {
        if (sessionRef.current?.token === startToken) {
          await signOut();
        }
      },
      finish,
    };
  }, [startPasswordChange, signOut]);

  const value = useMemo(
    () => ({
      user: data?.user,
      signIn,
      signOut,
      updateUser,
      startPasswordChange,
      startAccountDeletion,
      loading,
    }),
    [
      data,
      signIn,
      signOut,
      updateUser,
      startPasswordChange,
      startAccountDeletion,
      loading,
    ],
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
