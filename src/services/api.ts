import { create, isAxiosError } from 'axios';

// Em emulador Android, 10.0.2.2 aponta para o localhost da máquina host.
// Em dispositivo físico (Expo Go), defina EXPO_PUBLIC_API_URL com o IP da LAN.
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:3333';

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

export default api;
