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
