import { tooManyAttemptsMessage } from '../api';

function axiosError(status: number, data?: unknown) {
  return Object.assign(new Error('fail'), {
    isAxiosError: true,
    response: { status, data },
  });
}

describe('tooManyAttemptsMessage', () => {
  it.each([
    [1, '1 minuto'],
    [60, '1 minuto'],
    [61, '2 minutos'],
    [3600, '60 minutos'],
    [7200, '60 minutos'],
  ])('retryAfter %p vira %s', (retryAfter, time) => {
    expect(tooManyAttemptsMessage(axiosError(429, { retryAfter }))).toBe(
      `Tente novamente em ${time}.`,
    );
  });

  it.each([
    undefined,
    {},
    { retryAfter: null },
    { retryAfter: '60' },
    { retryAfter: 0 },
    { retryAfter: -5 },
    { retryAfter: NaN },
    { retryAfter: Infinity },
  ])('sem tempo válido (%p) usa o texto sem tempo', data => {
    expect(tooManyAttemptsMessage(axiosError(429, data))).toBe(
      'Tente novamente mais tarde.',
    );
  });

  it('ignora os demais erros', () => {
    expect(tooManyAttemptsMessage(axiosError(401))).toBeUndefined();
    expect(tooManyAttemptsMessage(new Error('fail'))).toBeUndefined();
    expect(tooManyAttemptsMessage(undefined)).toBeUndefined();
  });
});

describe('API_URL na versão final', () => {
  const original = process.env.EXPO_PUBLIC_API_URL;
  const globals = globalThis as unknown as { __DEV__: boolean };

  afterEach(() => {
    globals.__DEV__ = true;
    if (original === undefined) {
      delete process.env.EXPO_PUBLIC_API_URL;
    } else {
      process.env.EXPO_PUBLIC_API_URL = original;
    }
  });

  it.each([
    [undefined, ''],
    ['http://api.gobarber.com', ''],
    ['https://api.gobarber.com/', 'https://api.gobarber.com'],
  ])('com %p carrega o módulo e fica %p', (value, expected) => {
    globals.__DEV__ = false;
    if (value === undefined) {
      delete process.env.EXPO_PUBLIC_API_URL;
    } else {
      process.env.EXPO_PUBLIC_API_URL = value;
    }

    jest.isolateModules(() => {
      const loaded = jest.requireActual<typeof import('../api')>('../api');
      expect(loaded.API_URL).toBe(expected);
    });
  });
});
