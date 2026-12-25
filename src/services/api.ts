import { create, isAxiosError } from 'axios';

import { resolveApiUrl } from '../utils/resolveApiUrl';

// O Metro só substitui a variável escrita literalmente assim. Vazia: o App
// mostra a tela de erro e nenhuma requisição é feita.
export const API_URL =
  resolveApiUrl(process.env.EXPO_PUBLIC_API_URL, __DEV__) ?? '';

// Sem resposta em 15 s o axios aborta (error.response ausente), o que as
// telas tratam como falha de conexão. Uploads usam um limite maior.
export const REQUEST_TIMEOUT_MS = 15_000;
export const UPLOAD_TIMEOUT_MS = 60_000;

const api = create({
  baseURL: API_URL,
  timeout: REQUEST_TIMEOUT_MS,
});

/**
 * Em rotas autenticadas, o AuthProvider já avisa e encerra a sessão no 401.
 * As telas usam este helper para não mostrar um segundo aviso.
 */
export function isUnauthorized(error: unknown): boolean {
  return isAxiosError(error) && error.response?.status === 401;
}

/**
 * Texto do aviso quando a API bloqueia por excesso de tentativas (429);
 * `undefined` para qualquer outro erro.
 */
export function tooManyAttemptsMessage(error: unknown): string | undefined {
  if (!isAxiosError(error) || error.response?.status !== 429) {
    return undefined;
  }

  const retryAfter = (
    error.response.data as { retryAfter?: unknown } | undefined
  )?.retryAfter;

  if (
    typeof retryAfter !== 'number' ||
    !Number.isFinite(retryAfter) ||
    retryAfter <= 0
  ) {
    return 'Tente novamente mais tarde.';
  }

  const minutes = Math.min(Math.ceil(retryAfter / 60), 60);

  return `Tente novamente em ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}.`;
}

export default api;
