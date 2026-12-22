import React from 'react';
import { Alert, Text } from 'react-native';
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
} from '@testing-library/react-native';
import { AxiosError } from 'axios';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import api from '../../../services/api';
import type { AppScreenProps, AppStackParamList } from '../../../routes/types';
import CreateAppointment from '..';

// Guarda o onPress real de cada Button para acioná-lo duas vezes antes de
// qualquer re-render.
interface ButtonMockProps {
  children: string;
  onPress: () => unknown;
  disabled?: boolean;
  [key: string]: unknown;
}

const mockPressHandlers: Record<string, () => unknown> = {};

jest.mock('../../../components/Button', () => {
  const { Pressable, Text: RNText } = jest.requireActual('react-native');
  const { createElement } = jest.requireActual('react');

  return {
    __esModule: true,
    default: ({
      children,
      onPress,
      disabled,
      ...rest
    }: ButtonMockProps) => {
      mockPressHandlers[children] = onPress;

      return createElement(
        Pressable,
        { accessibilityRole: 'button', onPress, disabled, ...rest },
        createElement(RNText, null, children),
      );
    },
  };
});

jest.mock('../../../hooks/auth', () => ({
  useAuth: () => ({
    user: { id: '1', name: 'João', email: 'j@g.com', avatar_url: null },
    signOut: jest.fn(),
  }),
}));

const ana = { id: 'p1', name: 'Ana', avatar_url: null };
const bia = { id: 'p2', name: 'Bia', avatar_url: null };

const Stack = createNativeStackNavigator<AppStackParamList>();

const DashboardScreen = () => <Text>Tela dashboard</Text>;
const CreatedScreen = ({ route }: AppScreenProps<'AppointmentCreated'>) => (
  <Text>Criado {route.params.date}</Text>
);

type Params = Record<string, number>;

function deferred<T = unknown>() {
  let resolve!: (value: { data: T }) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<{ data: T }>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

function httpError(status: number | undefined, message?: string) {
  const error = new AxiosError('fail');
  if (status) {
    error.response = { status, data: { message } } as AxiosError['response'];
  }
  return error;
}

const allHours = (free: number[]) =>
  Array.from({ length: 10 }, (_, i) => ({
    hour: i + 8,
    available: free.includes(i + 8),
  }));

const monthDays = (blocked: number[] = [], length = 31) =>
  Array.from({ length }, (_, i) => ({
    day: i + 1,
    available: !blocked.includes(i + 1),
  }));

// Hoje é sexta, 18/12/2026, 09:00 (local).
const NOW = new Date(2026, 11, 18, 9, 0, 0);

let get: jest.SpyInstance;
let post: jest.SpyInstance;
let alert: jest.SpyInstance;
let monthHandler: (url: string, params: Params) => Promise<{ data: unknown }>;
let dayHandler: (url: string, params: Params) => Promise<{ data: unknown }>;

// fromDashboard: a tela de agendamento é aberta a partir do Dashboard (existe
// uma tela anterior para onde voltar), como no app.
async function renderScreen(providerId = 'p1', fromDashboard = false) {
  const navigation = createNavigationContainerRef<AppStackParamList>();

  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 640 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <NavigationContainer ref={navigation}>
        <Stack.Navigator
          initialRouteName={fromDashboard ? 'Dashboard' : 'CreateAppointment'}
          screenOptions={{ headerShown: false }}
        >
          <Stack.Screen name="Dashboard" component={DashboardScreen} />
          <Stack.Screen
            name="CreateAppointment"
            component={CreateAppointment}
            initialParams={{ providerId }}
          />
          <Stack.Screen name="AppointmentCreated" component={CreatedScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>,
  );

  if (fromDashboard) {
    await act(async () => navigation.navigate('CreateAppointment', { providerId }));
  }

  return navigation;
}

const btn = (name: string | RegExp, extra: object = {}) =>
  screen.getByRole('button', { name, ...extra });

async function pickDay(label: string) {
  const user = userEvent.setup();

  await user.press(await screen.findByRole('button', { name: label }));
  await screen.findAllByText(/Manhã|Tarde|Nenhum horário/);
}

const dayCalls = () =>
  get.mock.calls.filter(([url]) => url.endsWith('/day-availability')).length;

describe('CreateAppointment - lacunas e tentativas de quebrar', () => {
  beforeEach(() => {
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
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    monthHandler = async () => ({ data: monthDays() });
    dayHandler = async () => ({ data: allHours([8, 10, 14]) });
    get = jest.spyOn(api, 'get').mockImplementation((async (
      url: string,
      config?: { params?: Params },
    ) => {
      if (url === '/providers') {
        return { data: [ana, bia] };
      }
      if (url.endsWith('/month-availability')) {
        return monthHandler(url, config?.params ?? {});
      }
      return dayHandler(url, config?.params ?? {});
    }) as never);
    post = jest.spyOn(api, 'post').mockResolvedValue({ data: {} });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  describe('b) trava síncrona do POST', () => {
    it('dois acionamentos de Agendar no mesmo tick geram um único POST', async () => {
      const request = deferred();
      post.mockReturnValue(request.promise);
      const user = userEvent.setup();
      await renderScreen();
      await pickDay('21 de dezembro');
      await user.press(btn('10:00'));

      // O onPress guardado é o do render com hora escolhida (botão habilitado).
      const onPress = mockPressHandlers.Agendar;
      await act(async () => {
        void onPress();
        void onPress();
      });

      expect(post).toHaveBeenCalledTimes(1);

      await act(async () => request.resolve({ data: {} }));
      expect(await screen.findByText(/^Criado /)).toBeOnTheScreen();
      expect(post).toHaveBeenCalledTimes(1);
    });

    it('depois de um erro a trava é liberada e é possível agendar de novo', async () => {
      post.mockRejectedValueOnce(httpError(500));
      const user = userEvent.setup();
      await renderScreen();
      await pickDay('21 de dezembro');
      await user.press(btn('10:00'));

      await user.press(btn('Agendar'));
      await user.press(await screen.findByRole('button', { name: '10:00' }));
      await user.press(btn('Agendar'));

      expect(post).toHaveBeenCalledTimes(2);
      expect(await screen.findByText(/^Criado /)).toBeOnTheScreen();
    });

    it('voltar fisicamente durante o POST e sucesso depois: sem reset, só avisa', async () => {
      const request = deferred();
      post.mockReturnValue(request.promise);
      // Instante diferente do cálculo local: o aviso mostra a hora escolhida.
      dayHandler = async () => ({
        data: [
          {
            hour: 10,
            available: true,
            date: new Date(2026, 11, 21, 13).toISOString(),
          },
        ],
      });
      const user = userEvent.setup();
      const navigation = await renderScreen('p1', true);
      await pickDay('21 de dezembro');
      await user.press(btn('10:00'));
      await user.press(btn('Agendar'));

      await act(async () => navigation.goBack());
      expect(navigation.getCurrentRoute()?.name).toBe('Dashboard');

      await act(async () => request.resolve({ data: {} }));

      expect(navigation.getCurrentRoute()?.name).toBe('Dashboard');
      expect(screen.queryByText(/^Criado /)).toBeNull();
      expect(alert).toHaveBeenCalledTimes(1);
      expect(alert).toHaveBeenCalledWith(
        'Agendamento concluído',
        'Segunda, dia 21 de dezembro de 2026 às 10:00h',
      );
    });

    it('durante o POST prestador, dia e voltar ficam travados', async () => {
      const request = deferred();
      post.mockReturnValue(request.promise);
      const user = userEvent.setup();
      const navigation = await renderScreen('p1', true);
      await pickDay('21 de dezembro');
      await user.press(btn('10:00'));
      await user.press(btn('Agendar'));

      await user.press(screen.getByRole('button', { name: 'Bia' }));
      await user.press(screen.getByRole('button', { name: '22 de dezembro' }));
      await user.press(screen.getByRole('button', { name: 'Voltar' }));

      expect(
        screen.getByRole('button', { name: 'Ana', selected: true }),
      ).toBeOnTheScreen();
      expect(
        screen.getByRole('button', { name: '21 de dezembro', selected: true }),
      ).toBeOnTheScreen();
      expect(navigation.getCurrentRoute()?.name).toBe('CreateAppointment');

      await act(async () => request.resolve({ data: {} }));
    });
  });

  describe('d) erro de rede no POST', () => {
    it('o axios usa timeout de 15 s e o estouro (sem response) cai no aviso de conexão', async () => {
      expect(api.defaults.timeout).toBe(15000);
      post.mockRejectedValue(
        new AxiosError('timeout of 15000ms exceeded', 'ECONNABORTED'),
      );
      const user = userEvent.setup();
      await renderScreen();
      await pickDay('21 de dezembro');
      await user.press(btn('10:00'));

      await user.press(btn('Agendar'));

      expect(alert).toHaveBeenCalledWith(
        'Erro no agendamento',
        expect.stringContaining('falha de conexão'),
      );
    });

    it('data passada (mensagem da API com typo e espaço final) mostra aviso próprio', async () => {
      post.mockRejectedValue(
        httpError(400, "You cant't create an appointment on a past date. "),
      );
      const user = userEvent.setup();
      await renderScreen();
      await pickDay('21 de dezembro');
      await user.press(btn('10:00'));

      await user.press(btn('Agendar'));

      expect(alert).toHaveBeenCalledWith(
        'Erro no agendamento',
        'Este horário já passou. Escolha outro.',
      );
    });

    it('avisa que pode ter sido criado, recarrega os horários, limpa a hora e permanece', async () => {
      post.mockRejectedValue(httpError(undefined));
      const user = userEvent.setup();
      const navigation = await renderScreen();
      await pickDay('21 de dezembro');
      await user.press(btn('10:00'));
      const before = dayCalls();

      await user.press(btn('Agendar'));

      expect(alert).toHaveBeenCalledTimes(1);
      expect(alert).toHaveBeenCalledWith(
        'Erro no agendamento',
        expect.stringContaining('Ele pode ter sido criado'),
      );
      expect(dayCalls()).toBe(before + 1);
      expect(get).toHaveBeenLastCalledWith('/providers/p1/day-availability', {
        params: { day: 21, month: 12, year: 2026 },
      });
      expect(
        await screen.findByRole('button', { name: '10:00', selected: false }),
      ).toBeOnTheScreen();
      expect(btn('Agendar', { disabled: true })).toBeOnTheScreen();
      expect(navigation.getCurrentRoute()?.name).toBe('CreateAppointment');
    });

    it('os horários recarregados refletem o servidor (horário agora ocupado)', async () => {
      post.mockRejectedValue(httpError(undefined));
      let calls = 0;
      dayHandler = async () => {
        calls += 1;

        return { data: allHours(calls === 1 ? [10, 14] : [14]) };
      };
      const user = userEvent.setup();
      await renderScreen();
      await pickDay('21 de dezembro');
      await user.press(btn('10:00'));
      await user.press(btn('Agendar'));

      expect(
        await screen.findByRole('button', { name: '10:00', disabled: true }),
      ).toBeOnTheScreen();
      expect(btn('14:00', { disabled: false })).toBeOnTheScreen();
    });

    it('500 do servidor mostra o aviso genérico (sem sugerir duplicidade) e recarrega', async () => {
      post.mockRejectedValue(httpError(500, 'boom'));
      const user = userEvent.setup();
      await renderScreen();
      await pickDay('21 de dezembro');
      await user.press(btn('10:00'));
      const before = dayCalls();

      await user.press(btn('Agendar'));

      expect(alert).toHaveBeenCalledWith(
        'Erro no agendamento',
        'Não foi possível criar o agendamento. Tente novamente.',
      );
      expect(dayCalls()).toBe(before + 1);
    });

    it('400 sem corpo/mensagem cai no aviso genérico', async () => {
      post.mockRejectedValue(httpError(400));
      const user = userEvent.setup();
      await renderScreen();
      await pickDay('21 de dezembro');
      await user.press(btn('10:00'));
      await user.press(btn('Agendar'));

      expect(alert).toHaveBeenCalledWith(
        'Erro no agendamento',
        'Não foi possível criar o agendamento. Tente novamente.',
      );
    });
  });

  describe('13) resposta atrasada de A não sobrescreve B', () => {
    it('mês anterior que responde depois do mês seguinte é descartado', async () => {
      const lateDec = deferred();
      monthHandler = (_url, params) =>
        params.month === 12
          ? lateDec.promise
          : Promise.resolve({ data: monthDays([10]) });
      const user = userEvent.setup();
      await renderScreen();

      await user.press(btn('Próximo mês, Janeiro 2027'));
      expect(await screen.findByText('Janeiro 2027')).toBeOnTheScreen();
      expect(btn('10 de janeiro', { disabled: true })).toBeOnTheScreen();

      await act(async () => lateDec.resolve({ data: monthDays() }));

      expect(btn('10 de janeiro', { disabled: true })).toBeOnTheScreen();
      expect(btn('11 de janeiro', { disabled: false })).toBeOnTheScreen();
    });

    it('horários do dia A que chegam depois da troca para B (mesmo mês) são descartados', async () => {
      const lateA = deferred();
      dayHandler = (_url, params) =>
        params.day === 21
          ? lateA.promise
          : Promise.resolve({ data: allHours([9]) });
      const user = userEvent.setup();
      await renderScreen();

      await user.press(await screen.findByRole('button', { name: '21 de dezembro' }));
      await user.press(btn('22 de dezembro'));
      await screen.findByText('Manhã');

      await act(async () => lateA.resolve({ data: allHours([15]) }));

      expect(btn('09:00', { disabled: false })).toBeOnTheScreen();
      expect(btn('15:00', { disabled: true })).toBeOnTheScreen();
    });

    it('horários do prestador A que chegam depois da troca para B são descartados', async () => {
      const lateA = deferred();
      dayHandler = url =>
        url.includes('/p1/')
          ? lateA.promise
          : Promise.resolve({ data: allHours([9]) });
      const user = userEvent.setup();
      await renderScreen();

      await user.press(await screen.findByRole('button', { name: '21 de dezembro' }));
      await user.press(btn('Bia'));
      await screen.findByText('Manhã');

      await act(async () => lateA.resolve({ data: allHours([15]) }));

      expect(btn('09:00', { disabled: false })).toBeOnTheScreen();
      expect(btn('15:00', { disabled: true })).toBeOnTheScreen();
    });

    it('erro atrasado do dia A não derruba a tela do dia B', async () => {
      const lateA = deferred();
      dayHandler = (_url, params) =>
        params.day === 21
          ? lateA.promise
          : Promise.resolve({ data: allHours([9]) });
      const user = userEvent.setup();
      await renderScreen();

      await user.press(await screen.findByRole('button', { name: '21 de dezembro' }));
      await user.press(btn('22 de dezembro'));
      await screen.findByText('Manhã');

      await act(async () => lateA.reject(httpError(undefined)));

      expect(screen.queryByText('Tentar novamente')).toBeNull();
      expect(btn('09:00', { disabled: false })).toBeOnTheScreen();
    });
  });

  describe('11/12) datas', () => {
    it('hoje é selecionável, mas horas já passadas ficam desabilitadas', async () => {
      dayHandler = async () => ({ data: allHours([8, 9, 10, 14]) });
      await renderScreen();
      await pickDay('18 de dezembro');

      expect(btn('08:00', { disabled: true })).toBeOnTheScreen();
      // Exatamente a hora atual (09:00) também conta como passada.
      expect(btn('09:00', { disabled: true })).toBeOnTheScreen();
      expect(btn('10:00', { disabled: false })).toBeOnTheScreen();
    });

    it('hoje só com horas passadas mostra "Nenhum horário disponível"', async () => {
      dayHandler = async () => ({ data: allHours([8, 9]) });
      await renderScreen();
      await pickDay('18 de dezembro');

      expect(
        await screen.findByText('Nenhum horário disponível neste dia.'),
      ).toBeOnTheScreen();
      expect(btn('Agendar', { disabled: true })).toBeOnTheScreen();
    });

    it('dia ausente da resposta e resposta vazia ficam desabilitados', async () => {
      monthHandler = async () => ({ data: monthDays([], 20) });
      await renderScreen();

      expect(
        await screen.findByRole('button', { name: '20 de dezembro', disabled: false }),
      ).toBeOnTheScreen();
      expect(btn('25 de dezembro', { disabled: true })).toBeOnTheScreen();
    });

    it('mês vazio de outro prestador é aplicado: dia escolhido é descartado e o calendário desabilita', async () => {
      const empty = deferred();
      monthHandler = async url =>
        url.includes('/p2/') ? empty.promise : { data: monthDays() };
      const user = userEvent.setup();
      await renderScreen();
      await pickDay('21 de dezembro');

      await user.press(screen.getByRole('button', { name: 'Bia' }));
      // Enquanto carrega, o dia anterior ainda está marcado.
      expect(
        screen.getByRole('button', { name: '21 de dezembro', selected: true }),
      ).toBeOnTheScreen();

      await act(async () => empty.resolve({ data: [] }));

      expect(
        await screen.findByText('Escolha um dia para ver os horários.'),
      ).toBeOnTheScreen();
      expect(
        btn('21 de dezembro', { disabled: true, selected: false }),
      ).toBeOnTheScreen();
      expect(btn('31 de dezembro', { disabled: true })).toBeOnTheScreen();
      expect(btn('Agendar', { disabled: true })).toBeOnTheScreen();
    });

    it('mês anterior bloqueado no mês atual; depois de avançar volta ao atual e bloqueia de novo', async () => {
      const user = userEvent.setup();
      await renderScreen();
      await screen.findByText('Dezembro 2026');

      expect(btn(/Mês anterior/, { disabled: true })).toBeOnTheScreen();
      await user.press(btn(/Mês anterior/));
      expect(screen.getByText('Dezembro 2026')).toBeOnTheScreen();

      await user.press(btn(/Próximo mês/));
      expect(await screen.findByText('Janeiro 2027')).toBeOnTheScreen();
      await user.press(btn(/Mês anterior/));

      expect(await screen.findByText('Dezembro 2026')).toBeOnTheScreen();
      expect(btn(/Mês anterior/, { disabled: true })).toBeOnTheScreen();
    });

    it('fevereiro de 2027 tem 28 dias', async () => {
      const user = userEvent.setup();
      await renderScreen();
      await screen.findByText('Dezembro 2026');

      await user.press(btn(/Próximo mês/));
      await user.press(btn(/Próximo mês/));

      expect(await screen.findByText('Fevereiro 2027')).toBeOnTheScreen();
      expect(btn('28 de fevereiro')).toBeOnTheScreen();
      expect(screen.queryByRole('button', { name: '29 de fevereiro' })).toBeNull();
    });
  });

  describe('14/16) envio', () => {
    it('trocar de dia depois de escolher a hora desabilita Agendar de novo', async () => {
      const user = userEvent.setup();
      await renderScreen();
      await pickDay('21 de dezembro');
      await user.press(btn('10:00'));
      expect(btn('Agendar', { disabled: false })).toBeOnTheScreen();

      await user.press(btn('22 de dezembro'));

      expect(btn('Agendar', { disabled: true })).toBeOnTheScreen();
      await user.press(btn('Agendar', { disabled: true }));
      expect(post).not.toHaveBeenCalled();
    });

    it('envia o prestador trocado e o ano virado (janeiro de 2027)', async () => {
      const user = userEvent.setup();
      await renderScreen();
      await screen.findByText('Dezembro 2026');
      await user.press(btn('Bia'));
      await user.press(btn(/Próximo mês/));
      await pickDay('5 de janeiro');
      await user.press(btn('14:00'));
      await user.press(btn('Agendar'));

      expect(post).toHaveBeenCalledTimes(1);
      expect(post).toHaveBeenCalledWith('/appointments', {
        providerId: 'p2',
        date: new Date(2027, 0, 5, 14).toISOString(),
      });
    });

    it.each([
      ['data inválida', { date: 'lixo' }],
      ['data vazia', { date: '' }],
      ['sem corpo', undefined],
      ['corpo nulo', null],
    ])('resposta com %s usa a data escolhida', async (_name, data) => {
      post.mockResolvedValue({ data });
      const user = userEvent.setup();
      const navigation = await renderScreen();
      await pickDay('21 de dezembro');
      await user.press(btn('10:00'));
      await user.press(btn('Agendar'));

      await screen.findByText(/^Criado /);
      expect(
        (navigation.getRootState()!.routes[1].params as { date: number }).date,
      ).toBe(new Date(2026, 11, 21, 10).getTime());
    });

    it('após o sucesso, voltar a partir da confirmação cai no Dashboard e não no formulário', async () => {
      const user = userEvent.setup();
      const navigation = await renderScreen();
      await pickDay('21 de dezembro');
      await user.press(btn('10:00'));
      await user.press(btn('Agendar'));
      await screen.findByText(/^Criado /);

      await act(async () => navigation.goBack());

      expect(await screen.findByText('Tela dashboard')).toBeOnTheScreen();
      expect(navigation.getRootState()!.routes.map(r => r.name)).toEqual([
        'Dashboard',
      ]);
    });
  });

  describe('3) falha em /providers', () => {
    it('a falha de prestadores não impede calendário e mostra erro com nova tentativa que só recarrega prestadores', async () => {
      let providerCalls = 0;
      get.mockImplementation((async (url: string, config?: { params?: Params }) => {
        if (url === '/providers') {
          providerCalls += 1;
          if (providerCalls === 1) {
            throw httpError(500);
          }

          return { data: [ana, bia] };
        }
        if (url.endsWith('/month-availability')) {
          return monthHandler(url, config?.params ?? {});
        }
        return dayHandler(url, config?.params ?? {});
      }) as never);
      const user = userEvent.setup();
      await renderScreen();

      expect(
        await screen.findByText('Não foi possível carregar os cabeleireiros.'),
      ).toBeOnTheScreen();
      expect(
        await screen.findByRole('button', { name: '21 de dezembro', disabled: false }),
      ).toBeOnTheScreen();
      const monthCallsBefore = get.mock.calls.filter(([u]) =>
        u.endsWith('/month-availability'),
      ).length;

      await user.press(btn('Tentar novamente'));

      expect(await screen.findByText('Bia')).toBeOnTheScreen();
      expect(
        get.mock.calls.filter(([u]) => u.endsWith('/month-availability')).length,
      ).toBe(monthCallsBefore);
    });
  });
});
