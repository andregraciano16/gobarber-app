import { resolveApiUrl } from '../resolveApiUrl';

describe('resolveApiUrl em desenvolvimento', () => {
  it.each([undefined, ''])('sem valor (%p) usa o padrão do emulador', value => {
    expect(resolveApiUrl(value, true)).toBe('http://10.0.2.2:3333');
  });

  it.each(['http://192.168.0.10:3333', 'http://192.168.0.10:3333/', 'qualquer'])(
    'usa %p como veio',
    value => {
      expect(resolveApiUrl(value, true)).toBe(value);
    },
  );
});

describe('resolveApiUrl na versão final', () => {
  it.each([
    ['https://api.gobarber.com', 'https://api.gobarber.com'],
    ['https://api.gobarber.com/', 'https://api.gobarber.com'],
    ['https://api.gobarber.com/v1//', 'https://api.gobarber.com/v1'],
    ['  HTTPS://API.gobarber.com:8443  ', 'HTTPS://API.gobarber.com:8443'],
    ['http://localhost:3333/', 'http://localhost:3333'],
    ['http://127.0.0.1', 'http://127.0.0.1'],
    ['http://[::1]:3333', 'http://[::1]:3333'],
    ['http://10.0.2.2:3333', 'http://10.0.2.2:3333'],
  ])('aceita %p', (value, expected) => {
    expect(resolveApiUrl(value, false)).toBe(expected);
  });

  it.each([
    undefined,
    '',
    '   ',
    'api.gobarber.com',
    '/api',
    'https://',
    'https:///caminho',
    'ftp://api.gobarber.com',
    'https://api gobarber.com',
    'https://api.gobarber.com:porta',
    'https://api.gobarber.com:70000',
    'https://api.gobarber.com?x=1',
    'https://api.gobarber.com#x',
    'https://usuario@api.gobarber.com',
    'http://api.gobarber.com',
    'http://192.168.0.10:3333',
    'http://localhost.gobarber.com',
    'http://127.0.0.1.gobarber.com',
    'http://localhost@gobarber.com',
  ])('recusa %p', value => {
    expect(resolveApiUrl(value, false)).toBeNull();
  });
});
