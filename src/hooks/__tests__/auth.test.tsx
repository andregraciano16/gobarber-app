import React from 'react';
import { Alert } from 'react-native';
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import {
  act,
  render,
  renderHook,
  waitFor,
} from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import api, { isUnauthorized } from '../../services/api';
import { AuthProvider, useAuth, TOKEN_KEY, USER_KEY } from '../auth';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual(
    '@react-native-async-storage/async-storage/jest/async-storage-mock',
  ),
);

const user = {
  id: '1',
  name: 'João',
  email: 'joao@gobarber.com',
  avatar_url: 'http://localhost/avatar.png',
};

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <AuthProvider>{children}</AuthProvider>
);

async function renderWithSession() {
  await AsyncStorage.multiSet([
    [TOKEN_KEY, 'tok'],
    [USER_KEY, JSON.stringify(user)],
  ]);
  const hook = await renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(hook.result.current.user).toEqual(user));

  return hook;
}

async function signInAs(
  result: { current: ReturnType<typeof useAuth> },
  token: string,
) {
  const post = jest
    .spyOn(api, 'post')
    .mockResolvedValueOnce({ data: { token, user } });

  await act(async () => {
    await result.current.signIn({ email: user.email, password: '123456' });
  });
  post.mockRestore();
}

function unauthorized(config: InternalAxiosRequestConfig) {
  return new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, undefined, {
    status: 401,
    statusText: 'Unauthorized',
    data: {},
    headers: {},
    config,
  });
}

describe('hook de auth', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    delete api.defaults.headers.common.Authorization;
    jest.restoreAllMocks();
  });

  it('carrega usuário salvo e configura o header', async () => {
    await AsyncStorage.multiSet([
      [TOKEN_KEY, 'tok'],
      [USER_KEY, JSON.stringify(user)],
    ]);

    const { result } = await renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user).toEqual(user);
    expect(api.defaults.headers.common.Authorization).toBe('Bearer tok');
  });

  it('signIn grava as chaves e o header', async () => {
    jest.spyOn(api, 'post').mockResolvedValue({ data: { token: 'abc', user } });

    const { result } = await renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.signIn({ email: user.email, password: '123456' });
    });

    expect(await AsyncStorage.getItem(TOKEN_KEY)).toBe('abc');
    expect(await AsyncStorage.getItem(USER_KEY)).toBe(JSON.stringify(user));
    expect(api.defaults.headers.common.Authorization).toBe('Bearer abc');
    expect(result.current.user).toEqual(user);
  });

  it('signOut limpa as chaves e o header', async () => {
    await AsyncStorage.multiSet([
      [TOKEN_KEY, 'tok'],
      [USER_KEY, JSON.stringify(user)],
    ]);

    const { result } = await renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.user).toEqual(user));

    await act(async () => {
      await result.current.signOut();
    });

    expect(await AsyncStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(await AsyncStorage.getItem(USER_KEY)).toBeNull();
    expect(api.defaults.headers.common.Authorization).toBeUndefined();
    expect(result.current.user).toBeUndefined();
  });

  it('signOut tenta a remoção de novo; se ainda falhar, rejeita e a memória já foi limpa', async () => {
    const { result } = await renderWithSession();
    // O mock do AsyncStorage é um jest.fn compartilhado: só implementações
    // "Once", para não vazarem para os outros testes.
    const remove = jest
      .spyOn(AsyncStorage, 'multiRemove')
      .mockRejectedValueOnce(new Error('storage'))
      .mockRejectedValueOnce(new Error('storage'));
    remove.mockClear();

    await act(async () => {
      await expect(result.current.signOut()).rejects.toThrow('storage');
    });

    expect(remove).toHaveBeenCalledTimes(2);
    expect(result.current.user).toBeUndefined();
    expect(api.defaults.headers.common.Authorization).toBeUndefined();
  });

  it('signOut conclui se a segunda tentativa de remoção funcionar', async () => {
    const { result } = await renderWithSession();
    const remove = jest
      .spyOn(AsyncStorage, 'multiRemove')
      .mockRejectedValueOnce(new Error('storage'));
    remove.mockClear();

    await act(async () => {
      await result.current.signOut();
    });

    expect(remove).toHaveBeenCalledTimes(2);
    expect(await AsyncStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('JSON inválido limpa o storage e segue deslogado', async () => {
    await AsyncStorage.multiSet([
      [TOKEN_KEY, 'tok'],
      [USER_KEY, '{invalido'],
    ]);

    const { result } = await renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user).toBeUndefined();
    expect(await AsyncStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(await AsyncStorage.getItem(USER_KEY)).toBeNull();
    expect(api.defaults.headers.common.Authorization).toBeUndefined();
  });

  describe('updateUser', () => {
    const updated = { ...user, name: 'João Silva', avatar_url: null };

    it('atualiza estado e storage e preserva o token', async () => {
      const { result } = await renderWithSession();

      await act(async () => {
        await result.current.updateUser(updated);
      });

      expect(result.current.user).toEqual(updated);
      expect(await AsyncStorage.getItem(USER_KEY)).toBe(JSON.stringify(updated));
      expect(await AsyncStorage.getItem(TOKEN_KEY)).toBe('tok');
      expect(api.defaults.headers.common.Authorization).toBe('Bearer tok');
    });

    it('não faz nada sem sessão', async () => {
      const { result } = await renderHook(() => useAuth(), { wrapper });
      await waitFor(() => expect(result.current.loading).toBe(false));

      await act(async () => {
        await result.current.updateUser(updated);
      });

      expect(result.current.user).toBeUndefined();
      expect(await AsyncStorage.getItem(USER_KEY)).toBeNull();
    });

    it('ignora o usuário de uma sessão anterior', async () => {
      const { result } = await renderWithSession();

      await act(async () => {
        await result.current.updateUser({ ...updated, id: '2' });
      });

      expect(result.current.user).toEqual(user);
      expect(await AsyncStorage.getItem(USER_KEY)).toBe(JSON.stringify(user));
    });

    it.each(['updateUser antes', 'signOut antes'])(
      'não ressuscita a sessão com signOut simultâneo (%s)',
      async order => {
        const { result } = await renderWithSession();
        const { updateUser, signOut } = result.current;

        await act(async () => {
          await Promise.all(
            order === 'signOut antes'
              ? [signOut(), updateUser(updated)]
              : [updateUser(updated), signOut()],
          );
        });

        expect(result.current.user).toBeUndefined();
        expect(await AsyncStorage.getItem(USER_KEY)).toBeNull();
        expect(await AsyncStorage.getItem(TOKEN_KEY)).toBeNull();
      },
    );
  });

  describe('401', () => {
    const originalAdapter = api.defaults.adapter;
    let alert: jest.SpyInstance;

    beforeEach(() => {
      alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
      api.defaults.adapter = async config => {
        throw unauthorized(config);
      };
    });

    afterEach(() => {
      api.defaults.adapter = originalAdapter;
    });

    it('avisa uma só vez com vários 401 e volta a avisar na sessão seguinte', async () => {
      const { result } = await renderWithSession();

      await act(async () => {
        const results = await Promise.allSettled([
          api.get('/providers'),
          api.get('/profile'),
          api.get('/providers'),
        ]);

        // As telas continuam recebendo o erro original.
        results.forEach(item => {
          expect(item.status).toBe('rejected');
          expect(isUnauthorized((item as PromiseRejectedResult).reason)).toBe(
            true,
          );
        });
      });

      expect(alert).toHaveBeenCalledTimes(1);
      expect(alert).toHaveBeenCalledWith(
        'Sessão expirada',
        'Faça login novamente.',
      );
      expect(result.current.user).toBeUndefined();
      expect(await AsyncStorage.getItem(TOKEN_KEY)).toBeNull();
      expect(api.defaults.headers.common.Authorization).toBeUndefined();

      await signInAs(result, 'novo');
      await act(async () => {
        await api.get('/providers').catch(() => undefined);
      });

      expect(alert).toHaveBeenCalledTimes(2);
      expect(result.current.user).toBeUndefined();
    });

    it('não trata o 401 do login como sessão expirada', async () => {
      const { result } = await renderWithSession();

      await act(async () => {
        await expect(
          result.current.signIn({ email: user.email, password: 'errada' }),
        ).rejects.toThrow();
      });

      expect(alert).not.toHaveBeenCalled();
      expect(result.current.user).toEqual(user);
    });

    it('ignora o 401 atrasado de um token antigo', async () => {
      const { result } = await renderWithSession();
      let fail!: () => void;
      api.defaults.adapter = config =>
        new Promise((_, reject) => {
          fail = () => reject(unauthorized(config));
        });

      const late = api.get('/providers').catch(() => undefined);
      await waitFor(() => expect(fail).toBeDefined());

      await act(async () => {
        await result.current.signOut();
      });
      await signInAs(result, 'novo');
      await act(async () => {
        fail();
        await late;
      });

      expect(alert).not.toHaveBeenCalled();
      expect(result.current.user).toEqual(user);
      expect(await AsyncStorage.getItem(TOKEN_KEY)).toBe('novo');
    });

    it('trata o 401 da requisição feita assim que a tela monta', async () => {
      await AsyncStorage.multiSet([
        [TOKEN_KEY, 'tok'],
        [USER_KEY, JSON.stringify(user)],
      ]);
      const Screen = () => {
        React.useEffect(() => {
          api.get('/providers').catch(() => undefined);
        }, []);

        return null;
      };
      const Routes = () => (useAuth().user ? <Screen /> : null);

      await render(<Routes />, { wrapper });

      await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
      await waitFor(async () =>
        expect(await AsyncStorage.getItem(TOKEN_KEY)).toBeNull(),
      );
    });

    it('remove o interceptor ao desmontar', async () => {
      const { unmount } = await renderWithSession();
      await unmount();

      await api.get('/providers').catch(() => undefined);

      expect(alert).not.toHaveBeenCalled();
      expect(await AsyncStorage.getItem(TOKEN_KEY)).toBe('tok');
    });
  });
});
