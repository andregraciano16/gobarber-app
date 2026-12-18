import { resolveAvatarUrl } from '../resolveAvatarUrl';

const API = 'http://192.168.0.10:3333';

describe('resolveAvatarUrl', () => {
  it.each([null, undefined, '', '   '])('retorna null para %p', uri => {
    expect(resolveAvatarUrl(uri, API)).toBeNull();
  });

  it.each([
    ['http://localhost:3333/files/a.png', `${API}/files/a.png`],
    ['http://127.0.0.1:3333/files/a.png', `${API}/files/a.png`],
    ['https://LOCALHOST/files/a.png?v=1', `${API}/files/a.png?v=1`],
    ['http://localhost', API],
  ])('troca a origem local de %s', (uri, expected) => {
    expect(resolveAvatarUrl(uri, API)).toBe(expected);
  });

  it('usa somente a origem da URL da API', () => {
    expect(
      resolveAvatarUrl('http://localhost:3333/files/a.png', `${API}/v1/`),
    ).toBe(`${API}/files/a.png`);
  });

  it.each([
    'https://cdn.gobarber.com/files/a.png',
    'http://localhost.example.com/a.png',
    'https://cdn.gobarber.com/?from=http://localhost:3333/a.png',
  ])('mantém a URL externa %s', uri => {
    expect(resolveAvatarUrl(uri, API)).toBe(uri);
  });
});
