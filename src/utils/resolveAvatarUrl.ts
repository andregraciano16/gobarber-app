import { API_URL } from '../services/api';

const LOCAL_ORIGIN = /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?=[/?#]|$)/i;
const ORIGIN = /^https?:\/\/[^/?#]+/i;

/**
 * A API monta `avatar_url` com o próprio endereço (normalmente localhost), que
 * no emulador ou no celular aponta para o aparelho. Nesse caso, troca a origem
 * pela de `apiUrl`. URI nula ou vazia retorna `null`.
 */
export function resolveAvatarUrl(
  uri: string | null | undefined,
  apiUrl: string = API_URL,
): string | null {
  const trimmedUri = uri?.trim();

  if (!trimmedUri) {
    return null;
  }

  const apiOrigin = apiUrl.match(ORIGIN)?.[0];

  return apiOrigin
    ? trimmedUri.replace(LOCAL_ORIGIN, () => apiOrigin)
    : trimmedUri;
}
