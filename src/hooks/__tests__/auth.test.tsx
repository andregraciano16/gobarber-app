import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import api from '../../services/api';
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
});