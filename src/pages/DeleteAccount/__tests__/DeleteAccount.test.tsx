import React from 'react';
import { Alert, type AlertButton } from 'react-native';
import {
  createNavigationContainerRef,
  NavigationContainer,
} from '@react-navigation/native';
import {
  act,
  render,
  renderHook,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AppProvider from '../../../hooks';
import { TOKEN_KEY, USER_KEY, useAuth } from '../../../hooks/auth';
import Routes from '../../../routes';
import api, { REQUEST_TIMEOUT_MS } from '../../../services/api';
import type { AppStackParamList } from '../../../routes/types';
import * as cancellations from '../../MyAppointments/cancellations';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual(
    '@react-native-async-storage/async-storage/jest/async-storage-mock',
  ),
);

const sessionUser = {
  id: '1',
  name: 'João',
  email: 'joao@gobarber.com',
  avatar_url: null,
};
const otherUser = { ...sessionUser, id: '2', name: 'Maria' };

interface Reply {
  status?: number;
  data?: unknown;
}

let requests: InternalAxiosRequestConfig[];
let routes: Record<
  string,
  (config: InternalAxiosRequestConfig) => Reply | Promise<Reply>
>;
let alert: jest.SpyInstance;

// Adaptador no lugar da rede: os interceptors (401) continuam valendo.
async function adapter(config: InternalAxiosRequestConfig) {
  requests.push(config);
  const key = `${config.method} ${config.url}`;
  const { status = 200, data = [] } = (await routes[key]?.(config)) ?? {};
  const response = { status, data, statusText: '', headers: {}, config };

  if (status === 0) {
    throw new AxiosError('timeout', 'ECONNABORTED', config);
  }
  if (status >= 400) {
    throw new AxiosError('fail', 'ERR', config, undefined, response);
  }

  return response;
}

function deferred() {
  let resolve!: (reply: Reply) => void;
  const promise = new Promise<Reply>(done => (resolve = done));

  return { promise, resolve };
}

const posts = () =>
  requests.filter(
    item => item.method === 'post' && item.url === '/profile/deletion',
  );

const titles = () => alert.mock.calls.map(call => call[0]);

function buttons(): AlertButton[] {
  return alert.mock.calls[alert.mock.calls.length - 1][2] ?? [];
}

async function answer(text: 'Cancelar' | 'Excluir') {
  await act(async () => {
    buttons()
      .find(button => button.text === text)
      ?.onPress?.();
  });
}

async function renderApp() {
  const navigation = createNavigationContainerRef<AppStackParamList>();

  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 640 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <NavigationContainer ref={navigation}>
        <AppProvider>
          <Routes />
        </AppProvider>
      </NavigationContainer>
    </SafeAreaProvider>,
  );

  return navigation;
}

async function openScreen() {
  const user = userEvent.setup();
  const navigation = await renderApp();
  await user.press(
    await screen.findByRole('button', { name: 'Abrir perfil' }),
  );
  await user.press(
    await screen.findByRole('button', { name: 'Excluir minha conta' }),
  );
  await screen.findByText('Não dá para desfazer.');

  return { user, navigation };
}

const submitButton = () =>
  screen.getByRole('button', { name: 'Excluir minha conta' });

async function askDeletion(
  user: ReturnType<typeof userEvent.setup>,
  password = 'segredo1',
) {
  await user.type(screen.getByPlaceholderText('Senha'), password);
  await user.press(submitButton());
}

describe('DeleteAccount', () => {
  const originalAdapter = api.defaults.adapter;

  beforeEach(async () => {
    await AsyncStorage.clear();
    await AsyncStorage.multiSet([
      [TOKEN_KEY, 'tok'],
      [USER_KEY, JSON.stringify(sessionUser)],
    ]);
    requests = [];
    routes = {
      'get /profile': () => ({ data: sessionUser }),
      'get /profile/deletion': () => ({
        data: { as_client: 0, as_provider: 0 },
      }),
      'post /profile/deletion': () => ({ status: 204 }),
    };
    api.defaults.adapter = adapter;
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  });

  afterEach(() => {
    api.defaults.adapter = originalAdapter;
    delete api.defaults.headers.common.Authorization;
    jest.restoreAllMocks();
  });

  it.each([
    [
      { as_client: 1, as_provider: 2 },
      [
        '1 agendamento seu como cliente será cancelado.',
        '2 agendamentos de clientes com você como cabeleireiro serão cancelados.',
      ],
    ],
    [
      { as_client: 3, as_provider: 1 },
      [
        '3 agendamentos seus como cliente serão cancelados.',
        '1 agendamento de cliente com você como cabeleireiro será cancelado.',
      ],
    ],
    [{ as_client: 0, as_provider: 0 }, []],
  ])('contagens %j', async (data, lines) => {
    routes['get /profile/deletion'] = () => ({ data });
    await openScreen();

    for (const line of lines) {
      expect(await screen.findByText(line)).toBeOnTheScreen();
    }
    expect(screen.queryAllByText(/agendamento/)).toHaveLength(lines.length);
  });

  it('falha da contagem não bloqueia a exclusão', async () => {
    routes['get /profile/deletion'] = () => ({ status: 500 });
    const { user } = await openScreen();
    await askDeletion(user);
    await answer('Excluir');

    expect(screen.queryByText(/agendamento/)).toBeNull();
    expect(posts()).toHaveLength(1);
  });

  it('contagem que chega depois de sair da tela é ignorada', async () => {
    const late = deferred();
    routes['get /profile/deletion'] = () => late.promise;
    const { user } = await openScreen();
    await user.press(screen.getByRole('button', { name: 'Voltar' }));

    await act(async () =>
      late.resolve({ data: { as_client: 2, as_provider: 0 } }),
    );

    expect(screen.getByText('Meu perfil')).toBeOnTheScreen();
    expect(screen.queryByText(/agendamento/)).toBeNull();
    expect(alert).not.toHaveBeenCalled();
  });

  it('sem senha não pede confirmação', async () => {
    const { user } = await openScreen();
    await user.press(submitButton());

    expect(await screen.findByText('Informe sua senha')).toBeOnTheScreen();
    expect(alert).not.toHaveBeenCalled();
    expect(posts()).toHaveLength(0);
  });

  it('cancelar a confirmação não envia e permite pedir de novo', async () => {
    const { user } = await openScreen();
    await askDeletion(user);
    await user.press(submitButton());
    expect(alert).toHaveBeenCalledTimes(1);

    await answer('Cancelar');
    expect(posts()).toHaveLength(0);

    await user.press(submitButton());
    expect(alert).toHaveBeenCalledTimes(2);
  });

  it('envio único, com timeout, sem sair da tela durante o envio', async () => {
    const pending = deferred();
    routes['post /profile/deletion'] = () => pending.promise;
    const { user, navigation } = await openScreen();
    await askDeletion(user);
    const confirm = buttons().find(button => button.text === 'Excluir')!;

    await act(async () => {
      confirm.onPress?.();
      confirm.onPress?.();
    });

    expect(posts()).toHaveLength(1);
    expect(posts()[0].timeout).toBe(REQUEST_TIMEOUT_MS);
    expect(JSON.parse(posts()[0].data)).toEqual({ password: 'segredo1' });
    expect(
      screen.getByRole('button', { name: 'Excluindo...', busy: true }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Voltar' })).toBeDisabled();

    await act(async () => navigation.goBack());
    expect(screen.getByText('Não dá para desfazer.')).toBeOnTheScreen();

    await act(async () => pending.resolve({ status: 500 }));
    await act(async () => navigation.goBack());
    expect(await screen.findByText('Meu perfil')).toBeOnTheScreen();
  });

  it('sucesso: encerra a sessão, limpa o cache e avisa', async () => {
    const reset = jest.spyOn(cancellations, 'resetCancellations');
    const { user } = await openScreen();
    await askDeletion(user);
    await answer('Excluir');

    expect(await screen.findByText('Faça seu logon')).toBeOnTheScreen();
    expect(alert).toHaveBeenLastCalledWith('Conta excluída');
    expect(alert).toHaveBeenCalledTimes(2);
    expect(reset).toHaveBeenCalled();
    expect(api.defaults.headers.common.Authorization).toBeUndefined();
    await waitFor(async () =>
      expect(await AsyncStorage.getItem(TOKEN_KEY)).toBeNull(),
    );
    expect(await AsyncStorage.getItem(USER_KEY)).toBeNull();
    const stored = await AsyncStorage.multiGet(await AsyncStorage.getAllKeys());
    expect(JSON.stringify(stored)).not.toContain('segredo1');
  });

  it('sucesso mesmo com falha ao limpar o armazenamento', async () => {
    // Duas vezes: o signOut tenta de novo. O mock da biblioteca não se restaura.
    jest
      .spyOn(AsyncStorage, 'multiRemove')
      .mockRejectedValueOnce(new Error('disco'))
      .mockRejectedValueOnce(new Error('disco'));
    const { user } = await openScreen();
    await askDeletion(user);
    await answer('Excluir');

    expect(await screen.findByText('Faça seu logon')).toBeOnTheScreen();
    expect(titles()).toEqual(['Excluir minha conta', 'Conta excluída']);
  });

  it('senha errada: avisa, limpa o campo e mantém a sessão', async () => {
    routes['post /profile/deletion'] = () => ({
      status: 400,
      data: { message: 'Old password does not match' },
    });
    const { user } = await openScreen();
    await askDeletion(user);
    await answer('Excluir');

    expect(alert).toHaveBeenLastCalledWith(
      'Erro na exclusão',
      'A senha está incorreta.',
    );
    expect(screen.getByPlaceholderText('Senha').props.value).toBe('');
    expect(await AsyncStorage.getItem(TOKEN_KEY)).toBe('tok');
  });

  const unknown = 'A conta pode ter sido excluída. Entre de novo para conferir.';

  it.each([
    [
      { status: 429, data: { retryAfter: 120 } },
      'Muitas tentativas',
      'Tente novamente em 2 minutos.',
    ],
    [
      { status: 404 },
      'Exclusão indisponível',
      'O servidor ainda não permite excluir a conta. Tente novamente mais tarde.',
    ],
    [{ status: 500 }, 'Erro na exclusão', unknown],
    [{ status: 503 }, 'Erro na exclusão', unknown],
    [{ status: 0 }, 'Erro na exclusão', unknown],
  ])('resposta %j', async (reply, title, message) => {
    routes['post /profile/deletion'] = () => reply;
    const { user } = await openScreen();
    await askDeletion(user);
    await answer('Excluir');

    expect(alert).toHaveBeenLastCalledWith(title, message);
    expect(alert).toHaveBeenCalledTimes(2);
    expect(await AsyncStorage.getItem(TOKEN_KEY)).toBe('tok');
    expect(submitButton()).toBeEnabled();
  });

  it('401 numa repetição: só o aviso de sessão expirada', async () => {
    routes['post /profile/deletion'] = () => ({ status: 0 });
    const { user } = await openScreen();
    await askDeletion(user);
    await answer('Excluir');

    routes['post /profile/deletion'] = () => ({ status: 401 });
    await user.press(submitButton());
    await answer('Excluir');

    expect(await screen.findByText('Faça seu logon')).toBeOnTheScreen();
    expect(titles()).toEqual([
      'Excluir minha conta',
      'Erro na exclusão',
      'Excluir minha conta',
      'Sessão expirada',
    ]);
  });

  it('401 de outra requisição durante o envio não contradiz o sucesso', async () => {
    const pending = deferred();
    routes['post /profile/deletion'] = () => pending.promise;
    routes['get /other'] = () => ({ status: 401 });
    const { user } = await openScreen();
    await askDeletion(user);
    await answer('Excluir');

    await act(async () => {
      await api.get('/other').catch(() => undefined);
    });
    await act(async () => pending.resolve({ status: 204 }));

    expect(await screen.findByText('Faça seu logon')).toBeOnTheScreen();
    expect(titles()).toEqual(['Excluir minha conta', 'Conta excluída']);
  });

  it('o fim da exclusão não derruba a conta que entrou depois', async () => {
    routes['post sessions'] = () => ({
      data: { token: 'tok2', user: otherUser },
    });
    const { result } = await renderHook(() => useAuth(), {
      wrapper: AppProvider,
    });
    await waitFor(() => expect(result.current.user?.id).toBe('1'));
    let deletion!: ReturnType<typeof result.current.startAccountDeletion>;

    await act(async () => {
      deletion = result.current.startAccountDeletion();
      await result.current.signOut();
      await result.current.signIn({ email: 'm@g.com', password: '123456' });
    });
    await act(async () => {
      await deletion.signOut();
      deletion.finish();
    });

    expect(result.current.user?.id).toBe('2');
    expect(await AsyncStorage.getItem(TOKEN_KEY)).toBe('tok2');
  });

  it('mostra o link da Política de Privacidade', async () => {
    await renderApp();
    await openScreen();

    expect(
      screen.getByRole('link', { name: 'Política de Privacidade' }),
    ).toBeOnTheScreen();
  });
});
