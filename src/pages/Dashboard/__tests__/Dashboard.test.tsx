import React from 'react';
import { Alert, AppState, Text } from 'react-native';
import {
  createNavigationContainerRef,
  NavigationContainer,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  act,
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import Dashboard from '..';
import api from '../../../services/api';
import type { AppScreenProps, AppStackParamList } from '../../../routes/types';

const mockSignOut = jest.fn();

jest.mock('../../../hooks/auth', () => ({
  useAuth: () => ({
    user: { id: '1', name: 'João', email: 'j@g.com', avatar_url: null },
    signOut: mockSignOut,
  }),
}));

const ana = { id: 'p1', name: 'Ana', avatar_url: null };
const bia = { id: 'p2', name: 'Bia', avatar_url: null };

const Stack = createNativeStackNavigator<AppStackParamList>();

const ProfileScreen = () => <Text>Tela de perfil</Text>;
const AppointmentsScreen = () => <Text>Tela de agendamentos</Text>;
const CreateScreen = ({ route }: AppScreenProps<'CreateAppointment'>) => (
  <Text>Agendar com {route.params.providerId}</Text>
);

async function renderDashboard() {
  const navigation = createNavigationContainerRef<AppStackParamList>();

  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 640 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <NavigationContainer ref={navigation}>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Dashboard" component={Dashboard} />
          <Stack.Screen name="Profile" component={ProfileScreen} />
          <Stack.Screen
            name="MyAppointments"
            component={AppointmentsScreen}
          />
          <Stack.Screen name="CreateAppointment" component={CreateScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>,
  );

  return navigation;
}

function deferred() {
  let resolve!: (value: { data: unknown }) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<{ data: unknown }>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

describe('Dashboard', () => {
  // `get` responde só a /providers; os agendamentos têm o próprio mock.
  let get: jest.Mock;
  let getAppointments: jest.Mock;

  beforeEach(() => {
    mockSignOut.mockReset();
    get = jest.fn().mockResolvedValue({ data: [ana] });
    getAppointments = jest.fn().mockResolvedValue({ data: [] });
    jest
      .spyOn(api, 'get')
      .mockImplementation(((url: string) =>
        url === '/appointments' ? getAppointments() : get()) as never);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('mostra o carregamento e depois os prestadores', async () => {
    const request = deferred();
    get.mockReturnValue(request.promise);
    await renderDashboard();

    expect(screen.getByText('Cabeleireiros')).toBeOnTheScreen();
    expect(screen.getByLabelText('Carregando cabeleireiros')).toBeOnTheScreen();

    await act(async () => request.resolve({ data: [ana] }));

    expect(screen.getByText('Ana')).toBeOnTheScreen();
    expect(screen.getByText('8h às 18h')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Carregando cabeleireiros')).toBeNull();
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('abre o perfil pelo avatar, sem sair da conta', async () => {
    const user = userEvent.setup();
    await renderDashboard();

    await user.press(screen.getByRole('button', { name: 'Abrir perfil' }));

    expect(await screen.findByText('Tela de perfil')).toBeOnTheScreen();
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('abre os meus agendamentos', async () => {
    const user = userEvent.setup();
    await renderDashboard();

    await user.press(
      screen.getByRole('button', { name: 'Meus agendamentos' }),
    );

    expect(
      await screen.findByText('Tela de agendamentos'),
    ).toBeOnTheScreen();
  });

  it('abre o agendamento com o prestador escolhido', async () => {
    const user = userEvent.setup();
    await renderDashboard();

    await user.press(await screen.findByText('Ana'));

    expect(await screen.findByText('Agendar com p1')).toBeOnTheScreen();
  });

  it('mostra o erro e carrega ao tentar novamente', async () => {
    const user = userEvent.setup();
    get.mockRejectedValueOnce(new Error('Network Error'));
    await renderDashboard();

    await user.press(
      await screen.findByRole('button', { name: 'Tentar novamente' }),
    );

    expect(await screen.findByText('Ana')).toBeOnTheScreen();
    expect(screen.queryByText('Tentar novamente')).toBeNull();
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('401 com a sessão mantida oferece nova tentativa', async () => {
    const user = userEvent.setup();
    get.mockRejectedValueOnce(
      Object.assign(new Error('Unauthorized'), {
        isAxiosError: true,
        response: { status: 401 },
      }),
    );
    await renderDashboard();

    await user.press(
      await screen.findByRole('button', { name: 'Tentar novamente' }),
    );

    expect(await screen.findByText('Ana')).toBeOnTheScreen();
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('mostra a mensagem de lista vazia', async () => {
    get.mockResolvedValue({ data: [] });
    await renderDashboard();

    expect(
      await screen.findByText('Nenhum cabeleireiro disponível.'),
    ).toBeOnTheScreen();
  });

  it('recarrega ao voltar o foco sem esconder a lista, mesmo se falhar', async () => {
    const navigation = await renderDashboard();
    expect(await screen.findByText('Ana')).toBeOnTheScreen();

    const failing = deferred();
    get.mockReturnValue(failing.promise);
    await act(async () => navigation.navigate('Profile'));
    await act(async () => navigation.goBack());
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    expect(screen.getByText('Ana')).toBeOnTheScreen();

    await act(async () => failing.reject(new Error('Network Error')));
    expect(screen.getByText('Ana')).toBeOnTheScreen();
    expect(screen.queryByText('Tentar novamente')).toBeNull();

    get.mockResolvedValue({ data: [ana, bia] });
    await act(async () => navigation.navigate('Profile'));
    await act(async () => navigation.goBack());
    expect(await screen.findByText('Bia')).toBeOnTheScreen();
  });

  const active = { id: 'a1', canceled_by_provider: false };
  const canceled = (id: string, local_date = '2999-01-01') => ({
    id,
    local_date,
    canceled_by_provider: true,
  });
  const ONE = '1 horário cancelado pelo cabeleireiro';
  const NOTICE = /cancelados? p/;

  it('avisa um cancelamento e tocar leva aos agendamentos', async () => {
    const user = userEvent.setup();
    getAppointments.mockResolvedValue({ data: [active, canceled('a2')] });
    await renderDashboard();

    await user.press(await screen.findByRole('button', { name: ONE }));

    expect(
      await screen.findByText('Tela de agendamentos'),
    ).toBeOnTheScreen();
    expect(api.get).toHaveBeenCalledWith('/appointments', {
      params: { include_canceled: true },
    });
  });

  it('avisa no plural', async () => {
    getAppointments.mockResolvedValue({
      data: [canceled('a1'), canceled('a2')],
    });
    await renderDashboard();

    expect(
      await screen.findByText('2 horários cancelados por cabeleireiros'),
    ).toBeOnTheScreen();
  });

  it.each([
    ['falha', () => Promise.reject(new Error('Network Error'))],
    ['demora', () => new Promise(() => undefined)],
    ['API antiga', () => Promise.resolve({ data: [{ id: 'a1' }] })],
  ])('sem aviso em caso de %s, com os cabeleireiros', async (_, answer) => {
    getAppointments.mockImplementation(answer);
    const alert = jest.spyOn(Alert, 'alert');
    await renderDashboard();

    expect(await screen.findByText('Ana')).toBeOnTheScreen();
    expect(screen.queryByText(NOTICE)).toBeNull();
    expect(screen.queryByText('Tentar novamente')).toBeNull();
    expect(alert).not.toHaveBeenCalled();
  });

  it('atualiza o aviso a cada foco e o mantém se falhar', async () => {
    const navigation = await renderDashboard();
    await screen.findByText('Ana');
    const refocus = async () => {
      await act(async () => navigation.navigate('Profile'));
      await act(async () => navigation.goBack());
    };

    getAppointments.mockResolvedValue({ data: [canceled('a1')] });
    await refocus();
    expect(await screen.findByText(ONE)).toBeOnTheScreen();

    const failing = deferred();
    getAppointments.mockReturnValue(failing.promise);
    await refocus();
    expect(screen.getByText(ONE)).toBeOnTheScreen();
    await act(async () => failing.reject(new Error('Network Error')));
    expect(screen.getByText(ONE)).toBeOnTheScreen();

    getAppointments.mockResolvedValue({ data: [] });
    await refocus();
    await waitFor(() => expect(screen.queryByText(ONE)).toBeNull());
  });

  it('sem rede na virada do dia: o dia que passou sai do aviso', async () => {
    // Só o relógio é falso.
    jest.useFakeTimers({
      now: new Date(2026, 11, 24, 23, 59),
      doNotFake: [
        'nextTick',
        'performance',
        'queueMicrotask',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'setImmediate',
        'clearImmediate',
        'setInterval',
        'clearInterval',
        'setTimeout',
        'clearTimeout',
      ],
    });

    try {
      getAppointments.mockResolvedValue({
        data: [canceled('a1', '2026-12-24'), canceled('a2', '2026-12-28')],
      });
      const navigation = await renderDashboard();
      expect(
        await screen.findByText('2 horários cancelados por cabeleireiros'),
      ).toBeOnTheScreen();

      jest.setSystemTime(new Date(2026, 11, 25, 0, 1));
      getAppointments.mockRejectedValue(new Error('Network Error'));
      await act(async () => navigation.navigate('Profile'));
      await act(async () => navigation.goBack());

      expect(await screen.findByText(ONE)).toBeOnTheScreen();
    } finally {
      jest.useRealTimers();
    }
  });

  it('ignora agendamentos que chegam com a tela sem foco', async () => {
    const late = deferred();
    getAppointments.mockReturnValueOnce(late.promise);
    const navigation = await renderDashboard();
    await act(async () => navigation.navigate('Profile'));
    await act(async () => late.resolve({ data: [canceled('a1')] }));

    getAppointments.mockReturnValue(new Promise(() => undefined));
    await act(async () => navigation.goBack());

    expect(screen.queryByText(ONE)).toBeNull();
  });

  it('atualiza o aviso ao voltar do segundo plano', async () => {
    const listeners = new Set<(state: string) => void>();
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((
      _: string,
      listener: (state: string) => void,
    ) => {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    }) as never);
    await renderDashboard();
    await screen.findByText('Ana');

    getAppointments.mockResolvedValue({ data: [canceled('a1')] });
    await act(async () => listeners.forEach(l => l('background')));
    await act(async () => listeners.forEach(l => l('active')));

    expect(screen.getByText(ONE)).toBeOnTheScreen();
  });

  it('ignora a resposta atrasada de um foco anterior', async () => {
    const late = deferred();
    get.mockReturnValueOnce(late.promise);
    const navigation = await renderDashboard();

    get.mockResolvedValue({ data: [bia] });
    await act(async () => navigation.navigate('Profile'));
    await act(async () => navigation.goBack());
    expect(await screen.findByText('Bia')).toBeOnTheScreen();

    await act(async () => late.resolve({ data: [ana] }));

    expect(screen.getByText('Bia')).toBeOnTheScreen();
    expect(screen.queryByText('Ana')).toBeNull();
  });
});
