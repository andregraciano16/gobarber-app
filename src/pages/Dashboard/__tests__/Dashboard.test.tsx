import React from 'react';
import { Text } from 'react-native';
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
  let get: jest.SpyInstance;

  beforeEach(() => {
    mockSignOut.mockReset();
    get = jest.spyOn(api, 'get').mockResolvedValue({ data: [ana] });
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
