import type { Provider } from './provider';

export interface Appointment {
  id: string;
  /** Instante em ISO 8601 (UTC). Para exibir, use local_date e time. */
  date: string;
  /** 'yyyy-MM-dd' no fuso da barbearia. */
  local_date: string;
  /** 'HH:mm' no fuso da barbearia. */
  time: string;
  cancelable: boolean;
  provider: Provider | null;
}
