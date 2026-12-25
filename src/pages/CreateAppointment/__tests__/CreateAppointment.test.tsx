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

import CreateAppointment from '..';
import api from '../../../services/api';
import type { AppScreenProps, AppStackParamList } from '../../../routes/types';
import { formatFullDate } from '../../../utils/date';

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
    error.response = {
      status,
      data: { message },
    } as AxiosError['response'];
  }
  return error;
}

const allHours = (free: number[]) =>
  Array.from({ length: 10 }, (_, i) => ({
    hour: i + 8,
    available: free.includes(i + 8),
  }));

// Hoje é sexta, 18/12/2026, 09:00 (local).
const NOW = new Date(2026, 11, 18, 9, 0, 0);

let get: jest.SpyInstance;
let post: jest.SpyInstance;
let monthHandler: (url: string, params: Params) => Promise<{ data: unknown }>;
let dayHandler: (url: string, params: Params) => Promise<{ data: unknown }>;

const monthDays = (blocked: number[] = []) =>
  Array.from({ length: 31 }, (_, i) => ({
    day: i + 1,
    available: !blocked.includes(i + 1),
  }));

async function renderScreen(providerId = 'p1') {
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
          initialRouteName="CreateAppointment"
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

  return navigation;
}

const day = (label: string) => screen.getByRole('button', { name: label });
const hour = (label: string) => screen.getByRole('button', { name: label });

describe('CreateAppointment', () => {
  let alert: jest.SpyInstance;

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

  it('abre sem dia escolhido, com o prestador da rota e o mês atual', async () => {
    await renderScreen('p2');

    expect(await screen.findByText('Dezembro 2026')).toBeOnTheScreen();
    expect(screen.getByText('Cabeleireiros')).toBeOnTheScreen();
    expect(
      screen.getByText('Escolha um dia para ver os horários.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Bia', selected: true }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Agendar', disabled: true }),
    ).toBeOnTheScreen();
    expect(get).toHaveBeenCalledWith('/providers/p2/month-availability', {
      params: { month: 12, year: 2026 },
    });
    expect(
      screen.queryByRole('button', { selected: true, name: /de dezembro/ }),
    ).toBeNull();
  });

  it('desabilita dias durante o carregamento do mês, passados e indisponíveis', async () => {
    const month = deferred();
    monthHandler = () => month.promise;
    await renderScreen();

    expect(
      screen.getByRole('button', { name: '21 de dezembro', disabled: true }),
    ).toBeOnTheScreen();

    await act(async () => month.resolve({ data: monthDays([22]) }));

    expect(
      screen.getByRole('button', { name: '21 de dezembro', disabled: false }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: '22 de dezembro', disabled: true }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: '17 de dezembro', disabled: true }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: /Mês anterior/, disabled: true }),
    ).toBeOnTheScreen();
  });

  it('mostra horários em Manhã e Tarde, com indisponíveis desabilitados', async () => {
    const user = userEvent.setup();
    await renderScreen();
    await user.press(
      await screen.findByRole('button', { name: '21 de dezembro' }),
    );

    expect(await screen.findByText('Manhã')).toBeOnTheScreen();
    expect(screen.getByText('Tarde')).toBeOnTheScreen();
    expect(hour('10:00')).toBeEnabled();
    expect(
      screen.getByRole('button', { name: '09:00', disabled: true }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: '14:00', disabled: false }),
    ).toBeOnTheScreen();
  });

  it('mostra aviso em dia sem horários livres', async () => {
    dayHandler = async () => ({ data: allHours([]) });
    const user = userEvent.setup();
    await renderScreen();
    await user.press(
      await screen.findByRole('button', { name: '21 de dezembro' }),
    );

    expect(
      await screen.findByText('Nenhum horário disponível neste dia.'),
    ).toBeOnTheScreen();
  });

  it('só habilita Agendar com hora escolhida e envia o corpo correto', async () => {
    const user = userEvent.setup();
    const navigation = await renderScreen();
    await user.press(
      await screen.findByRole('button', { name: '21 de dezembro' }),
    );
    await screen.findByText('Manhã');

    expect(
      screen.getByRole('button', { name: 'Agendar', disabled: true }),
    ).toBeOnTheScreen();

    await user.press(hour('10:00'));
    await user.press(screen.getByRole('button', { name: 'Agendar' }));

    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith('/appointments', {
      providerId: 'p1',
      date: new Date(2026, 11, 21, 10).toISOString(),
    });
    expect(await screen.findByText(/^Criado /)).toBeOnTheScreen();
    expect(navigation.getRootState()!.routes.map(r => r.name)).toEqual([
      'Dashboard',
      'AppointmentCreated',
    ]);
    expect(
      (navigation.getRootState()!.routes[1].params as { date: number }).date,
    ).toBe(new Date(2026, 11, 21, 10).getTime());
  });

  // Instante de cada hora na barbearia, propositalmente 3h depois do cálculo
  // local do aparelho (vale em qualquer TZ).
  const shopHours = (dayOfMonth: number) =>
    allHours([8, 10, 14]).map(item => ({
      ...item,
      date: new Date(2026, 11, dayOfMonth, item.hour + 3).toISOString(),
    }));

  async function bookAtTen() {
    const user = userEvent.setup();
    const navigation = await renderScreen();
    await user.press(
      await screen.findByRole('button', { name: '21 de dezembro' }),
    );
    await screen.findByText('Manhã');
    await user.press(hour('10:00'));
    await user.press(screen.getByRole('button', { name: 'Agendar' }));
    await screen.findByText(/^Criado /);

    return (navigation.getRootState()!.routes[1].params as { date: number })
      .date;
  }

  it('envia o date da API e confirma a hora da barbearia', async () => {
    const instant = new Date(2026, 11, 21, 13).toISOString();
    dayHandler = async () => ({ data: shopHours(21) });
    post.mockResolvedValue({ data: { date: instant } });

    const shown = await bookAtTen();

    expect(post).toHaveBeenCalledWith('/appointments', {
      providerId: 'p1',
      date: instant,
    });
    expect(formatFullDate(new Date(shown))).toBe(
      'Segunda, dia 21 de dezembro de 2026 às 10:00h',
    );
  });

  it('não usa a data devolvida pelo POST na confirmação', async () => {
    post.mockResolvedValue({
      data: { date: new Date(2026, 11, 21, 11).toISOString() },
    });

    expect(await bookAtTen()).toBe(new Date(2026, 11, 21, 10).getTime());
  });

  it('com date inválido na API, envia o cálculo local', async () => {
    dayHandler = async () => ({
      data: allHours([10]).map(item => ({ ...item, date: 'lixo' })),
    });

    await bookAtTen();

    expect(post).toHaveBeenCalledWith('/appointments', {
      providerId: 'p1',
      date: new Date(2026, 11, 21, 10).toISOString(),
    });
  });

  it('bloqueia hora passada pelo instante da API, não pela hora local', async () => {
    // Aparelho às 09:00 de 18/12: 08:00 da barbearia ainda é futuro e 14:00
    // já passou.
    const at = (offsetHours: number) =>
      new Date(NOW.getTime() + offsetHours * 3600000).toISOString();
    dayHandler = async () => ({
      data: [
        { hour: 8, available: true, date: at(1) },
        { hour: 14, available: true, date: at(-1) },
        { hour: 15, available: true, date: at(0) },
      ],
    });
    const user = userEvent.setup();
    await renderScreen();
    await user.press(
      await screen.findByRole('button', { name: '18 de dezembro' }),
    );
    await screen.findByText('Manhã');

    expect(hour('08:00')).toBeEnabled();
    expect(
      screen.getByRole('button', { name: '14:00', disabled: true }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: '15:00', disabled: true }),
    ).toBeOnTheScreen();
  });

  it('toque duplo gera um único POST', async () => {
    const request = deferred();
    post.mockReturnValue(request.promise);
    const user = userEvent.setup();
    await renderScreen();
    await user.press(
      await screen.findByRole('button', { name: '21 de dezembro' }),
    );
    await screen.findByText('Manhã');
    await user.press(hour('10:00'));

    const button = screen.getByRole('button', { name: 'Agendar' });
    await user.press(button);
    await user.press(button);

    expect(post).toHaveBeenCalledTimes(1);
    // Seleção bloqueada durante o envio.
    expect(
      screen.getByRole('button', { name: '14:00', disabled: true }),
    ).toBeOnTheScreen();

    await act(async () => request.resolve({ data: {} }));
  });

  it('descarta a resposta atrasada do dia anterior', async () => {
    const late = deferred();
    const fast = deferred();
    dayHandler = (_url, params) =>
      params.day === 21 ? late.promise : fast.promise;
    const user = userEvent.setup();
    await renderScreen();

    await user.press(
      await screen.findByRole('button', { name: '21 de dezembro' }),
    );
    await user.press(day('23 de dezembro'));

    await act(async () => fast.resolve({ data: allHours([9]) }));
    await act(async () => late.resolve({ data: allHours([15]) }));

    expect(hour('09:00')).toBeEnabled();
    expect(
      screen.getByRole('button', { name: '15:00', disabled: true }),
    ).toBeOnTheScreen();
  });

  it('descarta a resposta atrasada do prestador anterior', async () => {
    const lateMonth = deferred();
    monthHandler = (url: string) =>
      url.includes('/p1/')
        ? lateMonth.promise
        : Promise.resolve({ data: monthDays([21]) });
    const user = userEvent.setup();
    await renderScreen();

    await user.press(await screen.findByRole('button', { name: 'Bia' }));
    expect(
      await screen.findByRole('button', {
        name: '21 de dezembro',
        disabled: true,
      }),
    ).toBeOnTheScreen();

    await act(async () => lateMonth.resolve({ data: monthDays() }));

    expect(
      screen.getByRole('button', { name: '21 de dezembro', disabled: true }),
    ).toBeOnTheScreen();
  });

  it('trocar prestador limpa horário e mantém o dia só se disponível', async () => {
    monthHandler = async url => ({
      data: url.includes('/p2/') ? monthDays([22]) : monthDays(),
    });
    const user = userEvent.setup();
    await renderScreen();
    await user.press(
      await screen.findByRole('button', { name: '21 de dezembro' }),
    );
    await screen.findByText('Manhã');
    await user.press(hour('10:00'));

    await user.press(screen.getByRole('button', { name: 'Bia' }));

    expect(
      await screen.findByRole('button', {
        name: '21 de dezembro',
        selected: true,
      }),
    ).toBeOnTheScreen();
    expect(
      await screen.findByRole('button', { name: '10:00', selected: false }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Agendar', disabled: true }),
    ).toBeOnTheScreen();
    expect(get).toHaveBeenCalledWith('/providers/p2/day-availability', {
      params: { day: 21, month: 12, year: 2026 },
    });
  });

  it('trocar prestador descarta o dia que ficou indisponível', async () => {
    monthHandler = async url => ({
      data: url.includes('/p2/') ? monthDays([21]) : monthDays(),
    });
    const user = userEvent.setup();
    await renderScreen();
    await user.press(
      await screen.findByRole('button', { name: '21 de dezembro' }),
    );
    await screen.findByText('Manhã');

    await user.press(screen.getByRole('button', { name: 'Bia' }));

    expect(
      await screen.findByText('Escolha um dia para ver os horários.'),
    ).toBeOnTheScreen();
  });

  it('trocar o mês limpa dia e horário', async () => {
    const user = userEvent.setup();
    await renderScreen();
    await user.press(
      await screen.findByRole('button', { name: '21 de dezembro' }),
    );
    await screen.findByText('Manhã');

    await user.press(screen.getByRole('button', { name: /Próximo mês/ }));

    expect(await screen.findByText('Janeiro 2027')).toBeOnTheScreen();
    expect(
      screen.getByText('Escolha um dia para ver os horários.'),
    ).toBeOnTheScreen();
    expect(get).toHaveBeenCalledWith('/providers/p1/month-availability', {
      params: { month: 1, year: 2027 },
    });
    expect(
      screen.getByRole('button', { name: /Mês anterior/, disabled: false }),
    ).toBeOnTheScreen();
  });

  it('mostra erro do mês e tenta novamente', async () => {
    monthHandler = jest
      .fn()
      .mockRejectedValueOnce(httpError(undefined))
      .mockResolvedValue({ data: monthDays() });
    const user = userEvent.setup();
    await renderScreen();

    await user.press(
      await screen.findByRole('button', { name: 'Tentar novamente' }),
    );

    expect(
      await screen.findByRole('button', {
        name: '21 de dezembro',
        disabled: false,
      }),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Tentar novamente')).toBeNull();
  });

  it('mostra erro dos horários e tenta novamente', async () => {
    dayHandler = jest
      .fn()
      .mockRejectedValueOnce(httpError(429))
      .mockResolvedValue({ data: allHours([10]) });
    const user = userEvent.setup();
    await renderScreen();
    await user.press(
      await screen.findByRole('button', { name: '21 de dezembro' }),
    );

    await user.press(
      await screen.findByRole('button', { name: 'Tentar novamente' }),
    );

    expect(await screen.findByText('Manhã')).toBeOnTheScreen();
  });

  it('mostra erro dos prestadores e tenta novamente', async () => {
    get.mockImplementationOnce(async () => {
      throw httpError(undefined);
    });
    const user = userEvent.setup();
    await renderScreen();

    await user.press(
      await screen.findByRole('button', { name: 'Tentar novamente' }),
    );

    expect(await screen.findByText('Ana')).toBeOnTheScreen();
  });

  it.each(['/providers', '/month-availability', '/day-availability'])(
    '401 em %s com a sessão mantida oferece nova tentativa',
    async failing => {
      const original = get.getMockImplementation()!;
      let failed = false;
      get.mockImplementation(async (url: string, config?: unknown) => {
        if (!failed && url.endsWith(failing)) {
          failed = true;
          throw httpError(401);
        }
        return original(url, config);
      });
      const user = userEvent.setup();
      await renderScreen();
      if (failing === '/day-availability') {
        await user.press(
          await screen.findByRole('button', { name: '21 de dezembro' }),
        );
      }

      await user.press(
        await screen.findByRole('button', { name: 'Tentar novamente' }),
      );

      expect(screen.queryByText('Tentar novamente')).toBeNull();
      expect(
        get.mock.calls.filter(([url]) => url.endsWith(failing)),
      ).toHaveLength(2);
      expect(alert).not.toHaveBeenCalled();
    },
  );

  it('400 de horário reservado: avisa, limpa a hora e recarrega o dia', async () => {
    post.mockRejectedValue(
      httpError(400, 'This appointment is already booked'),
    );
    const user = userEvent.setup();
    const navigation = await renderScreen();
    await user.press(
      await screen.findByRole('button', { name: '21 de dezembro' }),
    );
    await screen.findByText('Manhã');
    await user.press(hour('10:00'));
    const dayCalls = () =>
      get.mock.calls.filter(([url]) => url.endsWith('/day-availability'))
        .length;
    const before = dayCalls();

    await user.press(screen.getByRole('button', { name: 'Agendar' }));

    expect(alert).toHaveBeenCalledWith(
      'Erro no agendamento',
      'Este horário acabou de ser reservado. Escolha outro.',
    );
    expect(dayCalls()).toBe(before + 1);
    expect(
      await screen.findByRole('button', { name: '10:00', selected: false }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Agendar', disabled: true }),
    ).toBeOnTheScreen();
    expect(navigation.getCurrentRoute()?.name).toBe('CreateAppointment');
  });

  it('400 de agendamento repetido do cliente: avisa e limpa a hora, mantendo prestador e dia', async () => {
    post.mockRejectedValue(
      httpError(400, 'You already have an appointment at this time'),
    );
    const user = userEvent.setup();
    await renderScreen();
    await user.press(
      await screen.findByRole('button', { name: '21 de dezembro' }),
    );
    await screen.findByText('Manhã');
    await user.press(hour('10:00'));
    await user.press(screen.getByRole('button', { name: 'Agendar' }));

    expect(alert).toHaveBeenCalledWith(
      'Erro no agendamento',
      'Você já tem um agendamento neste horário. Escolha outro.',
    );
    expect(
      await screen.findByRole('button', { name: '10:00', selected: false }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Ana', selected: true }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: '21 de dezembro', selected: true }),
    ).toBeOnTheScreen();
  });

  it.each([
    [
      "You can't create appointment with yourself",
      'Você não pode agendar consigo mesmo.',
    ],
    ['Outra coisa', 'Não foi possível criar o agendamento. Tente novamente.'],
  ])('400 "%s" mostra aviso em português', async (message, expected) => {
    post.mockRejectedValue(httpError(400, message));
    const user = userEvent.setup();
    await renderScreen();
    await user.press(
      await screen.findByRole('button', { name: '21 de dezembro' }),
    );
    await screen.findByText('Manhã');
    await user.press(hour('10:00'));
    await user.press(screen.getByRole('button', { name: 'Agendar' }));

    expect(alert).toHaveBeenCalledWith('Erro no agendamento', expected);
  });

  it('erro de rede avisa que o agendamento pode ter sido criado', async () => {
    post.mockRejectedValue(httpError(undefined));
    const user = userEvent.setup();
    await renderScreen();
    await user.press(
      await screen.findByRole('button', { name: '21 de dezembro' }),
    );
    await screen.findByText('Manhã');
    await user.press(hour('10:00'));
    await user.press(screen.getByRole('button', { name: 'Agendar' }));

    expect(alert).toHaveBeenCalledWith(
      'Erro no agendamento',
      expect.stringContaining('pode ter sido criado'),
    );
  });

  it('429: avisa o tempo de espera e mantém a escolha', async () => {
    const error = httpError(429, 'Too many attempts');
    (error.response!.data as { retryAfter?: number }).retryAfter = 1800;
    post.mockRejectedValue(error);
    const user = userEvent.setup();
    await renderScreen();
    await user.press(
      await screen.findByRole('button', { name: '21 de dezembro' }),
    );
    await screen.findByText('Manhã');
    await user.press(hour('10:00'));
    const loads = get.mock.calls.length;
    await user.press(screen.getByRole('button', { name: 'Agendar' }));

    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith(
      'Muitas tentativas',
      'Tente novamente em 30 minutos.',
    );
    expect(get).toHaveBeenCalledTimes(loads);
    expect(
      screen.getByRole('button', { name: '10:00', selected: true }),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Agendar' })).toBeEnabled();
  });

  it('401 não mostra aviso', async () => {
    post.mockRejectedValue(httpError(401, 'Invalid JWT token'));
    const user = userEvent.setup();
    await renderScreen();
    await user.press(
      await screen.findByRole('button', { name: '21 de dezembro' }),
    );
    await screen.findByText('Manhã');
    await user.press(hour('10:00'));
    await user.press(screen.getByRole('button', { name: 'Agendar' }));

    expect(post).toHaveBeenCalledTimes(1);
    expect(alert).not.toHaveBeenCalled();
  });

  describe('cabeleireiro removido com a tela aberta', () => {
    const GONE =
      'Este cabeleireiro não está mais disponível. Escolha outro.';
    const removed = () => httpError(404, 'Provider not found');
    const urls = (end: string) =>
      get.mock.calls.filter(([url]) => (url as string).endsWith(end));

    // A lista do servidor já vem sem o removido a partir da segunda carga.
    function serveProviders(...lists: unknown[][]) {
      const base = get.getMockImplementation()!;
      let load = 0;
      get.mockImplementation((url: string, config?: unknown) => {
        if (url === '/providers') {
          const data = lists[Math.min(load, lists.length - 1)];
          load += 1;
          return Promise.resolve({ data });
        }
        return base(url, config);
      });
    }

    function expectGone() {
      expect(screen.getByText(GONE)).toBeOnTheScreen();
      expect(screen.queryByText('Tentar novamente')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Ana' })).toBeNull();
      expect(
        screen.getByRole('button', { name: 'Bia', selected: false }),
      ).toBeOnTheScreen();
      expect(
        screen.getByRole('button', { name: 'Agendar', disabled: true }),
      ).toBeOnTheScreen();
    }

    async function chooseDayAndHour(user: ReturnType<typeof userEvent.setup>) {
      await user.press(
        await screen.findByRole('button', { name: '21 de dezembro' }),
      );
      await user.press(await screen.findByRole('button', { name: '10:00' }));
    }

    it('404 no mês: avisa sem repetir e não escolhe outro', async () => {
      serveProviders([ana, bia], [bia]);
      monthHandler = async () => {
        throw removed();
      };
      await renderScreen();

      expect(await screen.findByText(GONE)).toBeOnTheScreen();
      expectGone();
      expect(urls('/month-availability')).toHaveLength(1);
      expect(urls('/providers')).toHaveLength(2);
      expect(alert).not.toHaveBeenCalled();
    });

    it('404 no dia: limpa dia e hora; escolher outro volta ao normal', async () => {
      // A recarga ainda traz o removido: ele sai mesmo assim.
      serveProviders([ana, bia]);
      dayHandler = async url => {
        if (url.includes('/p1/')) {
          throw removed();
        }
        return { data: allHours([10]) };
      };
      const user = userEvent.setup();
      await renderScreen();
      await user.press(
        await screen.findByRole('button', { name: '21 de dezembro' }),
      );

      expect(await screen.findByText(GONE)).toBeOnTheScreen();
      expectGone();
      expect(
        screen.queryByRole('button', { name: /de dezembro/, selected: true }),
      ).toBeNull();

      await user.press(screen.getByRole('button', { name: 'Bia' }));
      expect(screen.queryByText(GONE)).toBeNull();
      await chooseDayAndHour(user);
      expect(screen.getByRole('button', { name: 'Agendar' })).toBeEnabled();
      expect(alert).not.toHaveBeenCalled();
    });

    it('400 no envio: um único aviso, mesmo com toque duplo', async () => {
      serveProviders([ana, bia], [bia]);
      post.mockRejectedValue(httpError(400, 'Provider not found'));
      const user = userEvent.setup();
      await renderScreen();
      await chooseDayAndHour(user);
      // Depois da remoção, as disponibilidades também responderiam 404.
      monthHandler = dayHandler = async () => {
        throw removed();
      };
      const submit = screen.getByRole('button', { name: 'Agendar' });

      await user.press(submit);
      await user.press(submit);

      expect(post).toHaveBeenCalledTimes(1);
      expect(alert).toHaveBeenCalledTimes(1);
      expect(alert).toHaveBeenCalledWith('Erro no agendamento', GONE);
      expectGone();
    });

    it('lista vazia depois da remoção', async () => {
      serveProviders([ana], []);
      monthHandler = async () => {
        throw removed();
      };
      await renderScreen();

      expect(
        await screen.findByText('Nenhum cabeleireiro disponível.'),
      ).toBeOnTheScreen();
      expect(screen.queryByText(GONE)).toBeNull();
      expect(screen.queryByText('Tentar novamente')).toBeNull();
      expect(
        screen.getByRole('button', { name: 'Agendar', disabled: true }),
      ).toBeOnTheScreen();
    });

    it('404 atrasado de quem não está mais escolhido é ignorado', async () => {
      const late = deferred();
      monthHandler = url =>
        url.includes('/p1/')
          ? late.promise
          : Promise.resolve({ data: monthDays() });
      const user = userEvent.setup();
      await renderScreen();
      await user.press(await screen.findByRole('button', { name: 'Bia' }));

      await act(async () => late.reject(removed()));

      expect(screen.queryByText(GONE)).toBeNull();
      expect(screen.getByRole('button', { name: 'Ana' })).toBeOnTheScreen();
    });

    it('404 que chega depois de sair da tela não faz nada', async () => {
      const late = deferred();
      monthHandler = () => late.promise;
      const navigation = await renderScreen();
      await act(async () => navigation.navigate('Dashboard'));

      await act(async () => late.reject(removed()));

      expect(alert).not.toHaveBeenCalled();
    });

    it('404 com outra mensagem continua oferecendo nova tentativa', async () => {
      monthHandler = async () => {
        throw httpError(404, 'Route not found');
      };
      await renderScreen();

      expect(
        await screen.findByRole('button', { name: 'Tentar novamente' }),
      ).toBeOnTheScreen();
      expect(screen.queryByText(GONE)).toBeNull();
    });
  });
});
