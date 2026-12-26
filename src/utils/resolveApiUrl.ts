// Em emulador Android, 10.0.2.2 aponta para o localhost da máquina host.
// Em dispositivo físico (Expo Go), defina EXPO_PUBLIC_API_URL com o IP da LAN.
const DEV_API_URL = 'http://10.0.2.2:3333';

// Por regex: o `URL` do React Native é incompleto. Não aceita usuário, query nem hash.
const BASE_URL =
  /^(https?):\/\/(\[[0-9a-f:.]+\]|[a-z0-9_-]+(?:\.[a-z0-9_-]+)*\.?)(?::(\d{1,5}))?(?:\/[^\s?#]*)?$/i;
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]', '10.0.2.2'];

/**
 * Em desenvolvimento, usa o valor como veio ou o padrão do emulador. Na versão
 * final não há padrão: exige https (http só em host local) e tira a barra do
 * fim. `null` significa app sem endereço do servidor.
 */
export function resolveApiUrl(
  value: string | undefined,
  isDev: boolean,
): string | null {
  if (isDev) {
    return value || DEV_API_URL;
  }

  return validateReleaseUrl(value);
}

/** Regra da versão final, usada pelos endereços da API e da web. */
export function validateReleaseUrl(value: string | undefined): string | null {
  const url = value?.trim() ?? '';
  const match = url.match(BASE_URL);

  if (!match) {
    return null;
  }

  const [, protocol, host, port] = match;
  const insecure =
    protocol.toLowerCase() === 'http' &&
    !LOCAL_HOSTS.includes(host.toLowerCase());

  if (insecure || Number(port ?? 0) > 65535) {
    return null;
  }

  return url.replace(/\/+$/, '');
}
