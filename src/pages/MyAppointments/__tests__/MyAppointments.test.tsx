import React from 'react';
import { Alert, type AlertButton, AppState, Text } from 'react-native';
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
import { AxiosError } from 'axios';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import MyAppointments from '..';
import api from '../../../services/api';
import { resetCancellations } from '../cancellations';
import type { AppStackParamList } from '../../../routes/types';

const PROVIDER = { id: 'p1', name: 'Ana', avatar_url: null };
const first = {
  id: 'a1',
  date: '2026-12-28T13:00:00.000Z',
  local_date: '2026-12-28',
  time: '10:00',
  cancelable: true,
  provider: PROVIDER,
};
const second = {
  ...first,
  id: 'a2',
  local_date: '2027-01-01',
  time: '08:00',
  provider: { id: 'p2', name: 'Bia', avatar_url: null },
};

const CANCEL_ANA = 'Cancelar agendamento com Ana, 28 de dezembro às 10:00';
const CANCEL_BIA = 'Cancelar agendamento com Bia, 1 de janeiro às 08:00';
const WHEN = 'Segunda, dia 28 de dezembro de 2026 às 10:00h';
const EMPTY = 'Você não tem agendamentos futuros.';

const Stack = createNativeStackNavigator<AppStackParamList>();
const DashboardScreen = () => <Text>Tela dashboard</Text>;
const ProfileScreen = () => <Text>Tela de perfil</Text>;

async function renderScreen() {
  const navigation = createNavigationContainerRef<AppStackParamList>();

  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 640 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <NavigationContainer
        ref={navigation}
        initialState={{
          routes: [{ name: 'Dashboard' }, { name: 'MyAppointments' }],
        }}
      >
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Dashboard" component={DashboardScreen} />
          <Stack.Screen name="MyAppointments" component={MyAppointments} />
          <Stack.Screen name="Profile" component={ProfileScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>,
  );

  return navigation;
}

function deferred() {
  let resolve!: (value: { data: unknown }) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<{ data: unknown }>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

function httpError(status: number | undefined, message?: string) {
  const error = new AxiosError('fail');
  if (status) {
    error.response = {
      status,
      data: { message },
    } as AxiosError['response'];
  }
  return error;
}

describe('MyAppointments', () => {
  let get: jest.SpyInstance;
  let patch: jest.SpyInstance;
  let alert: jest.SpyInstance;

  const buttons = (call = 0) => alert.mock.calls[call][2] as AlertButton[];
  const confirm = (call = 0) => act(async () => buttons(call)[1].onPress!());

  beforeEach(() => {
    resetCancellations();
    get = jest
      .spyOn(api, 'get')
      .mockResolvedValue({ data: [first, second] });
    patch = jest.spyOn(api, 'patch').mockResolvedValue({ data: '' });
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  async function pressCancel(label = CANCEL_ANA) {
    const user = userEvent.setup();
    await user.press(await screen.findByRole('button', { name: label }));
  }

  it('mostra o carregamento e depois a lista, na ordem da API', async () => {
    const request = deferred();
    get.mockReturnValue(request.promise);
    await renderScreen();

    expect(screen.getByText('Meus agendamentos')).toBeOnTheScreen();
    expect(screen.getByLabelText('Carregando agendamentos')).toBeOnTheScreen();

    await act(async () => request.resolve({ data: [first, second] }));

    expect(get).toHaveBeenCalledWith('/appointments', {
      params: { include_canceled: true },
    });
    expect(screen.queryByLabelText('Carregando agendamentos')).toBeNull();
    expect(
      screen.getAllByText(/^(Ana|Bia)$/).map(node => node.props.children),
    ).toEqual(['Ana', 'Bia']);
    expect(screen.getByText(WHEN)).toBeOnTheScreen();
    expect(
      screen.getByText('Sexta, dia 1 de janeiro de 2027 às 08:00h'),
    ).toBeOnTheScreen();
  });

  it('mostra a lista vazia', async () => {
    get.mockResolvedValue({ data: [] });
    await renderScreen();

    expect(await screen.findByText(EMPTY)).toBeOnTheScreen();
  });

  it('mostra o erro e carrega ao tentar novamente', async () => {
    const user = userEvent.setup();
    get.mockRejectedValueOnce(httpError(undefined));
    await renderScreen();

    await user.press(
      await screen.findByRole('button', { name: 'Tentar novamente' }),
    );

    expect(await screen.findByText('Ana')).toBeOnTheScreen();
    expect(screen.queryByText('Tentar novamente')).toBeNull();
  });

  it('recarrega ao voltar o foco e mantém a lista se falhar', async () => {
    const navigation = await renderScreen();
    await screen.findByText('Ana');

    get.mockRejectedValue(httpError(undefined));
    await act(async () => navigation.navigate('Profile'));
    await act(async () => navigation.goBack());

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    expect(screen.getByText('Ana')).toBeOnTheScreen();
    expect(screen.queryByText('Tentar novamente')).toBeNull();
  });

  it('o botão voltar volta para a tela anterior', async () => {
    const user = userEvent.setup();
    await renderScreen();

    await user.press(screen.getByRole('button', { name: 'Voltar' }));

    expect(await screen.findByText('Tela dashboard')).toBeOnTheScreen();
  });

  it('sem cancelable: não tem botão e explica o prazo', async () => {
    get.mockResolvedValue({ data: [{ ...first, cancelable: false }] });
    await renderScreen();

    expect(
      await screen.findByText(
        'Cancelamento permitido só até 2 h antes do horário.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: CANCEL_ANA })).toBeNull();
  });

  it('cabeleireiro indisponível continua cancelável', async () => {
    get.mockResolvedValue({ data: [{ ...first, provider: null }] });
    await renderScreen();

    expect(
      await screen.findByText('Cabeleireiro indisponível'),
    ).toBeOnTheScreen();
    expect(
      screen.getByTestId('avatar-fallback', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
    await pressCancel(
      'Cancelar agendamento com Cabeleireiro indisponível, 28 de dezembro às 10:00',
    );
    await confirm();

    expect(patch).toHaveBeenCalledWith('/appointments/a1/cancel');
  });

  it('nome de 100 caracteres é limitado em linhas', async () => {
    const name = 'A'.repeat(100);
    get.mockResolvedValue({
      data: [{ ...first, provider: { ...PROVIDER, name } }],
    });
    await renderScreen();

    expect((await screen.findByText(name)).props.numberOfLines).toBe(3);
  });

  it('pede confirmação e desistir não chama a API', async () => {
    await renderScreen();
    await pressCancel();

    expect(alert).toHaveBeenCalledWith(
      'Cancelar agendamento',
      WHEN,
      expect.any(Array),
    );
    expect(buttons().map(({ text, style }) => [text, style])).toEqual([
      ['Voltar', 'cancel'],
      ['Cancelar agendamento', 'destructive'],
    ]);
    buttons()[0].onPress?.();
    expect(patch).not.toHaveBeenCalled();
    expect(screen.getByText('Ana')).toBeOnTheScreen();
  });

  it('envia um só PATCH, indica o envio e remove o item no 204', async () => {
    const request = deferred();
    patch.mockReturnValue(request.promise);
    await renderScreen();
    await pressCancel();
    await pressCancel();

    // Dois diálogos abertos e toques repetidos na confirmação.
    await confirm(0);
    await confirm(0);
    await confirm(1);

    expect(patch).toHaveBeenCalledTimes(1);
    expect(patch).toHaveBeenCalledWith('/appointments/a1/cancel');
    expect(screen.getByText('Cancelando...')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: CANCEL_ANA, busy: true }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: CANCEL_BIA })).toBeEnabled();

    alert.mockClear();
    await act(async () => request.resolve({ data: '' }));

    expect(screen.queryByText('Ana')).toBeNull();
    expect(screen.getByText('Bia')).toBeOnTheScreen();
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith('Agendamento cancelado', WHEN);
  });

  it('cancelar o último item mostra a lista vazia', async () => {
    get.mockResolvedValue({ data: [first] });
    await renderScreen();
    await pressCancel();
    await confirm();

    expect(screen.getByText(EMPTY)).toBeOnTheScreen();
  });

  it('saiu da tela durante o envio: avisa sem navegar', async () => {
    const request = deferred();
    patch.mockReturnValue(request.promise);
    const navigation = await renderScreen();
    await pressCancel();
    await confirm();
    await act(async () => navigation.goBack());
    alert.mockClear();

    await act(async () => request.resolve({ data: '' }));

    expect(alert).toHaveBeenCalledWith('Agendamento cancelado', WHEN);
    expect(navigation.getRootState()!.routes.map(r => r.name)).toEqual([
      'Dashboard',
    ]);
  });

  it('resposta antiga da lista não traz o item cancelado de volta', async () => {
    const navigation = await renderScreen();
    await screen.findByText('Ana');

    const cancel = deferred();
    patch.mockReturnValue(cancel.promise);
    await pressCancel();
    await confirm();

    // Recarga pedida antes de o cancelamento terminar e respondida depois.
    const reload = deferred();
    get.mockReturnValue(reload.promise);
    await act(async () => navigation.navigate('Profile'));
    await act(async () => navigation.goBack());
    await act(async () => cancel.resolve({ data: '' }));
    await act(async () => reload.resolve({ data: [first, second] }));

    expect(screen.queryByText('Ana')).toBeNull();
    expect(screen.getByText('Bia')).toBeOnTheScreen();
  });

  it('reaberta durante o envio: indica o envio e remove no 204', async () => {
    const request = deferred();
    patch.mockReturnValue(request.promise);
    const navigation = await renderScreen();
    await pressCancel();
    await confirm();
    await act(async () => navigation.goBack());
    await act(async () => navigation.navigate('MyAppointments'));

    const sending = await screen.findByRole('button', {
      name: CANCEL_ANA,
      busy: true,
    });
    expect(sending).toBeDisabled();
    await confirm(0);
    expect(patch).toHaveBeenCalledTimes(1);

    await act(async () => request.resolve({ data: '' }));

    expect(screen.queryByText('Ana')).toBeNull();
    expect(screen.getByText('Bia')).toBeOnTheScreen();
  });

  it('reaberta durante um envio que falha: o botão volta', async () => {
    const request = deferred();
    patch.mockReturnValue(request.promise);
    const navigation = await renderScreen();
    await pressCancel();
    await confirm();
    await act(async () => navigation.goBack());
    await act(async () => navigation.navigate('MyAppointments'));
    await screen.findByText('Ana');

    await act(async () => request.reject(httpError(500)));

    expect(screen.getByRole('button', { name: CANCEL_ANA })).toBeEnabled();
  });

  it.each([
    [
      'prazo',
      httpError(
        400,
        'Appointments can only be canceled up to 2 hours before the scheduled time',
      ),
      'O cancelamento é permitido só até 2 h antes do horário.',
      2,
    ],
    [
      '404',
      httpError(404, 'Appointment not found'),
      'Agendamento não encontrado.',
      2,
    ],
    [
      'sem conexão',
      httpError(undefined),
      'Não foi possível confirmar o cancelamento por falha de conexão. Ele pode ter sido feito: confira a lista antes de tentar de novo.',
      2,
    ],
    [
      'outro erro',
      httpError(500),
      'Não foi possível cancelar o agendamento. Tente novamente.',
      1,
    ],
  ])('erro de %s', async (_, error, message, loads) => {
    patch.mockRejectedValue(error);
    await renderScreen();
    await pressCancel();
    await confirm();

    expect(alert).toHaveBeenLastCalledWith('Erro no cancelamento', message);
    expect(get).toHaveBeenCalledTimes(loads);
    // Falhou: o item segue na lista e pode ser tentado de novo.
    expect(screen.getByRole('button', { name: CANCEL_ANA })).toBeEnabled();
  });

  const LABEL = 'Cancelado pelo cabeleireiro';
  const DEADLINE = 'Cancelamento permitido só até 2 h antes do horário.';
  const byProvider = {
    ...first,
    cancelable: false,
    canceled_by_provider: true,
  };

  it('cancelado pelo cabeleireiro: etiqueta, sem botão e sem prazo', async () => {
    get.mockResolvedValue({
      data: [byProvider, { ...second, canceled_by_provider: false }],
    });
    await renderScreen();

    expect(await screen.findByText(LABEL)).toBeOnTheScreen();
    expect(screen.getAllByText(LABEL)).toHaveLength(1);
    expect(
      screen.getByLabelText(
        `${LABEL}: agendamento com Ana, 28 de dezembro às 10:00`,
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: CANCEL_ANA })).toBeNull();
    expect(screen.queryByText(DEADLINE)).toBeNull();
    expect(screen.getByRole('button', { name: CANCEL_BIA })).toBeEnabled();
  });

  it('cabeleireiro cancelou antes: mostra a etiqueta na mesma tela', async () => {
    await renderScreen();
    await screen.findByText('Ana');

    get.mockResolvedValue({ data: [byProvider, second] });
    await pressCancel();
    await confirm();

    expect(await screen.findByText(LABEL)).toBeOnTheScreen();
    expect(screen.getByText('Ana')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: CANCEL_ANA })).toBeNull();
    expect(alert).toHaveBeenLastCalledWith('Agendamento cancelado', WHEN);
  });

  it('cancelamento normal: oculto durante a recarga e depois dela', async () => {
    await renderScreen();
    await screen.findByText('Ana');

    const reload = deferred();
    get.mockReturnValue(reload.promise);
    await pressCancel();
    await confirm();

    expect(get).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Ana')).toBeNull();

    // Resposta ainda desatualizada.
    await act(async () => reload.resolve({ data: [first, second] }));

    expect(screen.queryByText('Ana')).toBeNull();
    expect(screen.getByText('Bia')).toBeOnTheScreen();
  });

  it('recarrega ao voltar do segundo plano, só enquanto em foco', async () => {
    const listeners = new Set<(state: string) => void>();
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((
      _: string,
      listener: (state: string) => void,
    ) => {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    }) as never);
    const change = (state: string) =>
      act(async () => listeners.forEach(listener => listener(state)));
    const navigation = await renderScreen();
    await screen.findByText('Ana');

    await change('inactive');
    await change('active');
    expect(get).toHaveBeenCalledTimes(1);

    get.mockResolvedValue({ data: [byProvider] });
    await change('background');
    await change('active');
    expect(get).toHaveBeenCalledTimes(2);
    expect(screen.getByText(LABEL)).toBeOnTheScreen();

    await act(async () => navigation.navigate('Profile'));
    expect(listeners.size).toBe(0);
  });

  it('401 não mostra segundo aviso', async () => {
    patch.mockRejectedValue(httpError(401));
    await renderScreen();
    await pressCancel();
    await confirm();

    expect(alert).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledTimes(1);
  });
});
