import { create } from 'axios';

// Em emulador Android, 10.0.2.2 aponta para o localhost da máquina host.
// Em dispositivo físico (Expo Go), defina EXPO_PUBLIC_API_URL com o IP da LAN.
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:3333';

const api = create({
  baseURL: API_URL,
});

export default api;
