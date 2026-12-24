import { useCallback, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import api from '../services/api';
import type { Appointment } from '../types/appointment';

/** Carrega os agendamentos a cada foco da tela e na volta do segundo plano. */
export function useAppointments() {
  // undefined = ainda não carregado.
  const [appointments, setAppointments] = useState<Appointment[] | undefined>(
    undefined,
  );
  const [hasError, setHasError] = useState(false);
  const lastRequestRef = useRef(0);

  const reload = useCallback(async () => {
    lastRequestRef.current += 1;
    const request = lastRequestRef.current;

    setHasError(false);

    try {
      const response = await api.get<Appointment[]>('/appointments', {
        params: { include_canceled: true },
      });

      if (request === lastRequestRef.current) {
        setAppointments(response.data);
      }
    } catch {
      // Também no 401: a sessão pode continuar (troca de senha em andamento).
      if (request !== lastRequestRef.current) {
        return;
      }

      // Uma lista já carregada continua na tela se a atualização falhar.
      setAppointments(current => (current?.length ? current : undefined));
      setHasError(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();

      // 'inactive' sozinho (ex.: central de controle no iOS) não recarrega.
      let wasInBackground = false;
      const subscription = AppState.addEventListener('change', state => {
        if (state === 'background') {
          wasInBackground = true;
        } else if (state === 'active' && wasInBackground) {
          wasInBackground = false;
          reload();
        }
      });

      return () => {
        subscription.remove();
        // Descarta respostas que chegarem depois de sair da tela.
        lastRequestRef.current += 1;
      };
    }, [reload]),
  );

  return { appointments, hasError, reload };
}
