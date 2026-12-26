import { resolveWebUrl } from '../resolveWebUrl';

describe('resolveWebUrl', () => {
  it.each([undefined, '', '   '])(
    'devolve null sem a variável (%p), em dev e na versão final',
    value => {
      expect(resolveWebUrl(value, true)).toBeNull();
      expect(resolveWebUrl(value, false)).toBeNull();
    },
  );

  it('em dev aceita o IP da rede e tira a barra do fim', () => {
    expect(resolveWebUrl('http://192.168.0.10:3000/', true)).toBe(
      'http://192.168.0.10:3000',
    );
  });

  it('na versão final aceita https sem a barra do fim', () => {
    expect(resolveWebUrl('https://web.exemplo.com//', false)).toBe(
      'https://web.exemplo.com',
    );
  });

  it('na versão final aceita http em host local', () => {
    expect(resolveWebUrl('http://localhost:3000', false)).toBe(
      'http://localhost:3000',
    );
  });

  it.each([
    'http://web.exemplo.com',
    'web.exemplo.com',
    'ftp://web.exemplo.com',
    'https://web.exemplo.com?x=1',
    'https://web.exemplo.com:70000',
  ])('na versão final recusa %s', value => {
    expect(resolveWebUrl(value, false)).toBeNull();
  });
});
