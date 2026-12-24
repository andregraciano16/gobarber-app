import React from 'react';
import { Alert } from 'react-native';
import {
  createNavigationContainerRef,
  NavigationContainer,
} from '@react-navigation/native';
import {
  act,
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AppProvider from '../hooks';
import { TOKEN_KEY, USER_KEY } from '../hooks/auth';
import Routes from '../routes';
import api from '../services/api';
import type { AppStackParamList } from '../routes/types';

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
const ana = { id: 'p1', name: 'Ana', avatar_url: null };
const bia = { id: 'p2', name: 'Bia', avatar_url: null };

// Hoje é sexta, 18/12/2026, 09:00 (local).
const NOW = new Date(2026, 11, 18, 9, 0, 0);

const monthDays = () =>
  Array.from({ length: 31 }, (_, i) => ({ day: i + 1, available: true }));
const hours = () =>
  Array.from({ length: 10 }, (_, i) => ({
    hour: i + 8,
    available: [10, 14].includes(i + 8),
  }));

function unauthorized(config: InternalAxiosRequestConfig) {
  return new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, undefined, {
    status: 401,
    statusText: 'Unauthorized',
    data: {},
    headers: {},
    config,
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

async function seedSession() {
  await AsyncStorage.multiSet([
    [TOKEN_KEY, 'tok'],
    [USER_KEY, JSON.stringify(sessionUser)],
  ]);
}

const routeNames = (nav: {
  getRootState(): { routes: { name: string }[] } | undefined;
}) =>
  nav.getRootState()?.routes.map(route => route.name);

describe('integração: AuthProvider + rotas reais', () => {
  const originalAdapter = api.defaults.adapter;
  let alert: jest.SpyInstance;
  let get: jest.SpyInstance;
  let post: jest.SpyInstance;

  beforeEach(async () => {
    jest.useFakeTimers({
      now: NOW,
      doNotFake: [
        'hrtime',
        'nextTick',
        'performance',
        'queueMicrotask',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'requestIdleCallback',
        'cancelIdleCallback',
        'setImmediate',
        'clearImmediate',
        'setInterval',
        'clearInterval',
        'setTimeout',
        'clearTimeout',
      ],
    });
    await AsyncStorage.clear();
    delete api.defaults.headers.common.Authorization;
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    get = jest.spyOn(api, 'get').mockImplementation((async (url: string) => {
      if (url === '/profile') {
        return { data: sessionUser };
      }
      if (url === '/providers') {
        return { data: [ana, bia] };
      }
      if (url === '/appointments') {
        return { data: [] };
      }
      if (url.endsWith('/month-availability')) {
        return { data: monthDays() };
      }
      return { data: hours() };
    }) as never);
    post = jest.spyOn(api, 'post').mockResolvedValue({ data: {} });
  });

  afterEach(() => {
    api.defaults.adapter = originalAdapter;
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('recuperar senha: leva o e-mail, envia e volta ao login', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.type(
      await screen.findByPlaceholderText('E-mail'),
      'joao@gobarber.com',
    );
    await user.press(screen.getByText('Esqueci minha senha'));

    expect(await screen.findByText('Recupere sua senha')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Recuperar' }));

    expect(post).toHaveBeenCalledWith('/password/forgot', {
      email: 'joao@gobarber.com',
    });
    expect(await screen.findByText('Faça seu logon')).toBeOnTheScreen();
    expect(screen.queryByText('Recupere sua senha')).toBeNull();
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it('recuperar senha: voltar durante o envio não avisa quando a resposta chega', async () => {
    let resolve!: (value: unknown) => void;
    post.mockReturnValue(new Promise(done => (resolve = done)));
    const user = userEvent.setup();
    await renderApp();
    await user.press(await screen.findByText('Esqueci minha senha'));
    await user.type(
      await screen.findByPlaceholderText('E-mail'),
      'joao@gobarber.com',
    );
    await user.press(screen.getByRole('button', { name: 'Recuperar' }));
    await user.press(screen.getByText('Voltar para logon'));

    await act(async () => resolve({ data: {} }));

    expect(post).toHaveBeenCalledTimes(1);
    expect(alert).not.toHaveBeenCalled();
    expect(screen.getByText('Faça seu logon')).toBeOnTheScreen();
  });

  it('c) Dashboard -> CreateAppointment -> sucesso -> voltar cai no Dashboard', async () => {
    await seedSession();
    const user = userEvent.setup();
    const navigation = await renderApp();

    expect(await screen.findByText('Ana')).toBeOnTheScreen();
    await user.press(screen.getByText('Bia'));

    // Abre com o prestador tocado já selecionado.
    expect(
      await screen.findByRole('button', { name: 'Bia', selected: true }),
    ).toBeOnTheScreen();
    expect(routeNames(navigation)).toEqual(['Dashboard', 'CreateAppointment']);

    await user.press(
      await screen.findByRole('button', { name: '21 de dezembro' }),
    );
    await user.press(await screen.findByRole('button', { name: '10:00' }));
    await user.press(screen.getByRole('button', { name: 'Agendar' }));

    expect(await screen.findByText('Agendamento concluído')).toBeOnTheScreen();
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith('/appointments', {
      providerId: 'p2',
      date: new Date(2026, 11, 21, 10).toISOString(),
    });
    expect(routeNames(navigation)).toEqual(['Dashboard', 'AppointmentCreated']);

    // Botão "voltar" do sistema.
    await act(async () => navigation.goBack());

    expect(await screen.findByText('Bem vindo,', { exact: false })).toBeOnTheScreen();
    expect(screen.queryByText('Agendamento concluído')).toBeNull();
    expect(routeNames(navigation)).toEqual(['Dashboard']);
    expect(navigation.canGoBack()).toBe(false);
  });

  it('c) "Ok" na confirmação também leva ao Dashboard, que recarrega os prestadores', async () => {
    await seedSession();
    const user = userEvent.setup();
    const navigation = await renderApp();
    await user.press(await screen.findByText('Ana'));
    await user.press(
      await screen.findByRole('button', { name: '21 de dezembro' }),
    );
    await user.press(await screen.findByRole('button', { name: '14:00' }));
    await user.press(screen.getByRole('button', { name: 'Agendar' }));
    await screen.findByText('Agendamento concluído');
    const providerCalls = () =>
      get.mock.calls.filter(([url]) => url === '/providers').length;
    const before = providerCalls();

    await user.press(screen.getByRole('button', { name: 'Ok' }));

    expect(await screen.findByText('Ana')).toBeOnTheScreen();
    await waitFor(() => expect(providerCalls()).toBeGreaterThan(before));
    expect(routeNames(navigation)).toEqual(['Dashboard']);
  });

  it('"Ver meus agendamentos" no sucesso: voltar cai no Dashboard', async () => {
    await seedSession();
    const user = userEvent.setup();
    const navigation = await renderApp();
    await user.press(await screen.findByText('Ana'));
    await user.press(
      await screen.findByRole('button', { name: '21 de dezembro' }),
    );
    await user.press(await screen.findByRole('button', { name: '10:00' }));
    await user.press(screen.getByRole('button', { name: 'Agendar' }));
    await screen.findByText('Agendamento concluído');

    await user.press(
      screen.getByRole('button', { name: 'Ver meus agendamentos' }),
    );

    expect(
      await screen.findByText('Você não tem agendamentos futuros.'),
    ).toBeOnTheScreen();
    expect(routeNames(navigation)).toEqual(['Dashboard', 'MyAppointments']);

    await user.press(screen.getByRole('button', { name: 'Voltar' }));

    expect(await screen.findByText('Ana')).toBeOnTheScreen();
    expect(routeNames(navigation)).toEqual(['Dashboard']);
    expect(navigation.canGoBack()).toBe(false);
  });

  it('1) avatar abre o Profile sem encerrar a sessão e Voltar retorna ao Dashboard', async () => {
    await seedSession();
    const user = userEvent.setup();
    const navigation = await renderApp();
    await screen.findByText('Ana');

    await user.press(screen.getByRole('button', { name: 'Abrir perfil' }));

    expect(await screen.findByText('Meu perfil')).toBeOnTheScreen();
    expect(await AsyncStorage.getItem(TOKEN_KEY)).toBe('tok');

    await user.press(screen.getByRole('button', { name: 'Voltar' }));

    expect(await screen.findByText('Ana')).toBeOnTheScreen();
    expect(routeNames(navigation)).toEqual(['Dashboard']);
  });

  it('6) salvar o perfil atualiza estado e AsyncStorage, preserva o token e volta ao Dashboard com o novo nome', async () => {
    await seedSession();
    const put = jest.spyOn(api, 'put').mockResolvedValue({
      data: { ...sessionUser, name: 'Maria', email: 'maria@gobarber.com' },
    });
    const user = userEvent.setup();
    await renderApp();
    await screen.findByText('Ana');
    await user.press(screen.getByRole('button', { name: 'Abrir perfil' }));
    await screen.findByText('Meu perfil');

    await user.clear(screen.getByPlaceholderText('Nome'));
    await user.type(screen.getByPlaceholderText('Nome'), 'Maria');
    await user.clear(screen.getByPlaceholderText('E-mail'));
    await user.type(screen.getByPlaceholderText('E-mail'), 'maria@gobarber.com');
    await user.type(screen.getByPlaceholderText('Senha atual'), '123456');
    await user.press(screen.getByRole('button', { name: 'Confirmar mudanças' }));

    expect(put).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledWith('/profile', {
      name: 'Maria',
      email: 'maria@gobarber.com',
      oldPassword: '123456',
    });
    expect(await screen.findByText('Maria')).toBeOnTheScreen();
    expect(JSON.parse((await AsyncStorage.getItem(USER_KEY))!)).toMatchObject({
      id: '1',
      name: 'Maria',
      email: 'maria@gobarber.com',
    });
    expect(await AsyncStorage.getItem(TOKEN_KEY)).toBe('tok');
    expect(api.defaults.headers.common.Authorization).toBe('Bearer tok');
  });

  it('17) 401 numa tela autenticada: um único aviso, storage limpo e volta ao login', async () => {
    await seedSession();
    api.defaults.adapter = async config => {
      throw unauthorized(config);
    };
    get.mockRestore();

    await renderApp();

    expect(await screen.findByText('Faça seu logon')).toBeOnTheScreen();
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith('Sessão expirada', 'Faça login novamente.');
    expect(await AsyncStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(await AsyncStorage.getItem(USER_KEY)).toBeNull();
    expect(api.defaults.headers.common.Authorization).toBeUndefined();
  });

  it('17) senha errada no login mostra só o aviso próprio, sem "Sessão expirada"', async () => {
    post.mockRestore();
    api.defaults.adapter = async config => {
      throw unauthorized(config);
    };
    const user = userEvent.setup();
    await renderApp();

    await user.type(
      await screen.findByPlaceholderText('E-mail'),
      'joao@gobarber.com',
    );
    await user.type(screen.getByPlaceholderText('Senha'), 'errada1');
    await user.press(screen.getByRole('button', { name: 'Entrar' }));

    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    expect(alert).toHaveBeenCalledWith(
      'Erro na autenticação',
      'Ocorreu um erro ao fazer login, cheque as credenciais',
    );
    expect(alert).not.toHaveBeenCalledWith('Sessão expirada', expect.anything());
    expect(screen.getByText('Faça seu logon')).toBeOnTheScreen();
    expect(await AsyncStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('17) 401 durante o PUT do perfil: um aviso (o da sessão), nenhum aviso de erro da tela', async () => {
    await seedSession();
    const user = userEvent.setup();
    await renderApp();
    await screen.findByText('Ana');
    await user.press(screen.getByRole('button', { name: 'Abrir perfil' }));
    await screen.findByText('Meu perfil');
    jest.spyOn(api, 'put').mockRestore();
    api.defaults.adapter = async config => {
      throw unauthorized(config);
    };

    await user.press(screen.getByRole('button', { name: 'Confirmar mudanças' }));

    expect(await screen.findByText('Faça seu logon')).toBeOnTheScreen();
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith('Sessão expirada', 'Faça login novamente.');
    expect(await AsyncStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it.each([
    ['com token novo', 'novo'],
    ['sem token (API atual)', undefined],
  ])('troca de senha %s mantém conectado', async (_, token) => {
    await seedSession();
    const user = userEvent.setup();
    await renderApp();
    await screen.findByText('Ana');
    await user.press(screen.getByRole('button', { name: 'Abrir perfil' }));
    await screen.findByText('Meu perfil');
    jest.spyOn(api, 'put').mockRestore();
    get.mockRestore();
    api.defaults.adapter = async config => {
      if (config.method === 'put') {
        // Com a API nova, o token antigo já não vale antes de a resposta chegar.
        if (token) {
          await api.get('/providers').catch(() => undefined);
        }

        return {
          data: { ...sessionUser, token },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        };
      }
      if (config.headers.get('Authorization') !== `Bearer ${token ?? 'tok'}`) {
        throw unauthorized(config);
      }

      return {
        data: [ana, bia],
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };

    await user.type(screen.getByPlaceholderText('Senha atual'), '123456');
    await user.type(screen.getByPlaceholderText('Nova senha'), 'abcdef');
    await user.type(screen.getByPlaceholderText('Confirmar senha'), 'abcdef');
    await user.press(screen.getByRole('button', { name: 'Confirmar mudanças' }));

    expect(await screen.findByText('Ana')).toBeOnTheScreen();
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith('Perfil atualizado com sucesso!');
    expect(await AsyncStorage.getItem(TOKEN_KEY)).toBe(token ?? 'tok');
    expect(await AsyncStorage.getItem(USER_KEY)).toBe(
      JSON.stringify(sessionUser),
    );
    expect(api.defaults.headers.common.Authorization).toBe(
      `Bearer ${token ?? 'tok'}`,
    );
  });

  it('401 durante a troca de senha, fora do Profile: tentar novamente funciona', async () => {
    await seedSession();
    const user = userEvent.setup();
    await renderApp();
    await screen.findByText('Ana');
    await user.press(screen.getByRole('button', { name: 'Abrir perfil' }));
    await screen.findByText('Meu perfil');
    jest.spyOn(api, 'put').mockRestore();
    get.mockRestore();
    let answerPut!: () => void;
    api.defaults.adapter = config => {
      const ok = (data: unknown) => ({
        data,
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      });

      if (config.method === 'put') {
        return new Promise(resolve => {
          answerPut = () => resolve(ok({ ...sessionUser, token: 'novo' }));
        });
      }
      // O servidor já trocou a senha: só o token novo vale.
      if (config.headers.get('Authorization') !== 'Bearer novo') {
        return Promise.reject(unauthorized(config));
      }

      return Promise.resolve(
        ok(config.url === '/providers' ? [ana, bia] : monthDays()),
      );
    };

    await user.type(screen.getByPlaceholderText('Senha atual'), '123456');
    await user.type(screen.getByPlaceholderText('Nova senha'), 'abcdef');
    await user.type(screen.getByPlaceholderText('Confirmar senha'), 'abcdef');
    await user.press(screen.getByRole('button', { name: 'Confirmar mudanças' }));
    await user.press(screen.getByRole('button', { name: 'Voltar' }));
    await user.press(await screen.findByText('Ana'));
    await waitFor(() =>
      expect(
        screen.getAllByRole('button', { name: 'Tentar novamente' }),
      ).toHaveLength(2),
    );

    await act(async () => answerPut());
    for (const button of screen.getAllByRole('button', {
      name: 'Tentar novamente',
    })) {
      await user.press(button);
    }

    expect(
      await screen.findByRole('button', { name: 'Bia' }),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Tentar novamente')).toBeNull();
    expect(alert).not.toHaveBeenCalledWith('Sessão expirada', expect.anything());
    expect(await AsyncStorage.getItem(TOKEN_KEY)).toBe('novo');
  });

  it('429 durante o PUT do perfil: avisa e mantém a sessão', async () => {
    await seedSession();
    const user = userEvent.setup();
    await renderApp();
    await screen.findByText('Ana');
    await user.press(screen.getByRole('button', { name: 'Abrir perfil' }));
    await screen.findByText('Meu perfil');
    jest.spyOn(api, 'put').mockRestore();
    api.defaults.adapter = async config => {
      throw new AxiosError(
        'Too Many Requests',
        'ERR_BAD_REQUEST',
        config,
        undefined,
        {
          status: 429,
          statusText: 'Too Many Requests',
          data: { retryAfter: 120 },
          headers: {},
          config,
        },
      );
    };

    await user.press(screen.getByRole('button', { name: 'Confirmar mudanças' }));

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        'Muitas tentativas',
        'Tente novamente em 2 minutos.',
      ),
    );
    expect(alert).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Meu perfil')).toBeOnTheScreen();
    expect(await AsyncStorage.getItem(TOKEN_KEY)).toBe('tok');
    expect(api.defaults.headers.common.Authorization).toBe('Bearer tok');
  });

  it('o aviso de cancelamento não passa para a conta seguinte', async () => {
    await seedSession();
    let offline = false;
    get.mockImplementation((async (url: string) => {
      if (url === '/appointments') {
        if (offline) {
          throw new AxiosError('Network Error');
        }

        return {
          data: [
            { id: 'a1', local_date: '2026-12-28', canceled_by_provider: true },
          ],
        };
      }

      return { data: url === '/profile' ? sessionUser : [ana, bia] };
    }) as never);
    post.mockResolvedValue({
      data: { token: 'outro', user: { ...sessionUser, id: '2' } },
    });
    const user = userEvent.setup();
    await renderApp();
    const notice = '1 horário cancelado pelo cabeleireiro';
    expect(await screen.findByText(notice)).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Abrir perfil' }));
    await user.press(await screen.findByRole('button', { name: 'Sair' }));
    const buttons = alert.mock.calls[alert.mock.calls.length - 1][2] as {
      text: string;
      onPress?: () => void;
    }[];
    await act(async () => buttons.find(b => b.text === 'Sair')?.onPress?.());

    offline = true;
    await user.type(
      await screen.findByPlaceholderText('E-mail'),
      'outro@gobarber.com',
    );
    await user.type(screen.getByPlaceholderText('Senha'), '123456');
    await user.press(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText('Ana')).toBeOnTheScreen();
    expect(screen.queryByText(notice)).toBeNull();
  });

  it('18) Sair só limpa a sessão depois de confirmar', async () => {
    await seedSession();
    const user = userEvent.setup();
    await renderApp();
    await screen.findByText('Ana');
    await user.press(screen.getByRole('button', { name: 'Abrir perfil' }));
    await screen.findByText('Meu perfil');

    await user.press(screen.getByRole('button', { name: 'Sair' }));

    expect(await AsyncStorage.getItem(TOKEN_KEY)).toBe('tok');
    expect(screen.getByText('Meu perfil')).toBeOnTheScreen();

    const buttons = alert.mock.calls[alert.mock.calls.length - 1][2] as {
      text: string;
      onPress?: () => void;
    }[];
    await act(async () => buttons.find(b => b.text === 'Sair')?.onPress?.());

    expect(await screen.findByText('Faça seu logon')).toBeOnTheScreen();
    expect(await AsyncStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(await AsyncStorage.getItem(USER_KEY)).toBeNull();
    expect(alert).not.toHaveBeenCalledWith('Sessão expirada', expect.anything());
  });
});
