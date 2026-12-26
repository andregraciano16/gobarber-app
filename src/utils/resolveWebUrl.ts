import { validateReleaseUrl } from './resolveApiUrl';

/**
 * Endereço da web. Mesma regra da API na versão final; em desenvolvimento usa o
 * valor como veio (sem a barra do fim) e não há padrão: `null` sem a variável.
 */
export function resolveWebUrl(
  value: string | undefined,
  isDev: boolean,
): string | null {
  if (isDev) {
    return value?.trim().replace(/\/+$/, '') || null;
  }

  return validateReleaseUrl(value);
}
