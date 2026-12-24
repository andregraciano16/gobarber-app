import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useFocusEffect } from '@react-navigation/native';
import { isAxiosError } from 'axios';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Avatar from '../../components/Avatar';
import Button from '../../components/Button';
import api, { isUnauthorized } from '../../services/api';
import type { AppScreenProps } from '../../routes/types';
import type { Appointment } from '../../types/appointment';
import { formatShopDate, formatShopDayTime } from '../../utils/date';
import {
  finishCancellation,
  startCancellation,
  useCancellations,
} from './cancellations';
import {
  AppointmentsList,
  Card,
  CardInfo,
  CardRow,
  Container,
  DateText,
  Header,
  HeaderTitle,
  IconButton,
  Message,
  Notice,
  ProviderName,
} from './styles';

const UNAVAILABLE_PROVIDER = 'Cabeleireiro indisponível';
const DEADLINE_ERROR =
  'O cancelamento é permitido só até 2 h antes do horário.';
const NOT_FOUND_ERROR = 'Agendamento não encontrado.';
const GENERIC_ERROR =
  'Não foi possível cancelar o agendamento. Tente novamente.';
const NETWORK_ERROR =
  'Não foi possível confirmar o cancelamento por falha de conexão. Ele pode ter sido feito: confira a lista antes de tentar de novo.';

/** `reload`: a lista na tela pode estar desatualizada. */
function cancelError(error: unknown): { message: string; reload: boolean } {
  if (isAxiosError(error)) {
    if (!error.response) {
      return { message: NETWORK_ERROR, reload: true };
    }

    if (error.response.status === 404) {
      return { message: NOT_FOUND_ERROR, reload: true };
    }

    const message = (error.response.data as { message?: unknown } | undefined)
      ?.message;

    if (
      error.response.status === 400 &&
      message ===
        'Appointments can only be canceled up to 2 hours before the scheduled time'
    ) {
      return { message: DEADLINE_ERROR, reload: true };
    }
  }

  return { message: GENERIC_ERROR, reload: false };
}

const MyAppointments: React.FC<AppScreenProps<'MyAppointments'>> = ({
  navigation,
}) => {
  const { top, bottom } = useSafeAreaInsets();

  // undefined = ainda não carregado.
  const [appointments, setAppointments] = useState<Appointment[] | undefined>(
    undefined,
  );
  const [hasError, setHasError] = useState(false);
  const lastRequestRef = useRef(0);

  const { sending, canceled } = useCancellations();
  // Filtra ao exibir: uma resposta antiga não traz de volta um item cancelado.
  const visible = appointments?.filter(item => !canceled.has(item.id));

  const loadAppointments = useCallback(async () => {
    lastRequestRef.current += 1;
    const request = lastRequestRef.current;

    setHasError(false);

    try {
      const response = await api.get<Appointment[]>('/appointments');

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
      loadAppointments();

      return () => {
        // Descarta respostas que chegarem depois de sair da tela.
        lastRequestRef.current += 1;
      };
    }, [loadAppointments]),
  );

  const cancelAppointment = useCallback(
    async ({ id, local_date, time }: Appointment) => {
      // Trava síncrona: um envio por item, mesmo com toques repetidos.
      if (!startCancellation(id)) {
        return;
      }

      let succeeded = false;

      try {
        await api.patch(`/appointments/${id}/cancel`);

        succeeded = true;
        Alert.alert('Agendamento cancelado', formatShopDate(local_date, time));
      } catch (error) {
        if (isUnauthorized(error)) {
          return;
        }

        const { message, reload } = cancelError(error);

        Alert.alert('Erro no cancelamento', message);

        // Fora da tela não precisa: o próximo foco já recarrega.
        if (reload && navigation.isFocused()) {
          loadAppointments();
        }
      } finally {
        finishCancellation(id, succeeded);
      }
    },
    [loadAppointments, navigation],
  );

  const confirmCancel = useCallback(
    (appointment: Appointment) => {
      Alert.alert(
        'Cancelar agendamento',
        formatShopDate(appointment.local_date, appointment.time),
        [
          { text: 'Voltar', style: 'cancel' },
          {
            text: 'Cancelar agendamento',
            style: 'destructive',
            onPress: () => void cancelAppointment(appointment),
          },
        ],
      );
    },
    [cancelAppointment],
  );

  const renderListState = () => {
    if (hasError) {
      return (
        <>
          <Message>Não foi possível carregar os agendamentos.</Message>
          <Button onPress={loadAppointments}>Tentar novamente</Button>
        </>
      );
    }

    if (!visible) {
      return (
        <ActivityIndicator
          accessibilityLabel="Carregando agendamentos"
          size="large"
          color="#999"
        />
      );
    }

    return <Message>Você não tem agendamentos futuros.</Message>;
  };

  const renderAppointment = (appointment: Appointment) => {
    const { id, local_date, time, cancelable, provider } = appointment;
    const name = provider?.name ?? UNAVAILABLE_PROVIDER;
    const canceling = sending.has(id);

    return (
      <Card>
        <CardRow>
          <Avatar uri={provider?.avatar_url} size={72} />

          <CardInfo>
            <ProviderName numberOfLines={3}>{name}</ProviderName>
            <DateText>{formatShopDate(local_date, time)}</DateText>
          </CardInfo>
        </CardRow>

        {cancelable ? (
          <Button
            accessibilityLabel={`Cancelar agendamento com ${name}, ${formatShopDayTime(local_date, time)}`}
            accessibilityState={{ busy: canceling, disabled: canceling }}
            disabled={canceling}
            style={{ marginTop: 16 }}
            onPress={() => confirmCancel(appointment)}
          >
            {canceling ? 'Cancelando...' : 'Cancelar'}
          </Button>
        ) : (
          <Notice>Cancelamento permitido só até 2 h antes do horário.</Notice>
        )}
      </Card>
    );
  };

  return (
    <Container>
      <Header $topInset={top}>
        <IconButton
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          onPress={() => navigation.goBack()}
        >
          <Feather name="chevron-left" size={24} color="#999591" />
        </IconButton>
        <HeaderTitle>Meus agendamentos</HeaderTitle>
      </Header>

      <AppointmentsList
        data={visible}
        extraData={sending}
        keyExtractor={appointment => appointment.id}
        contentContainerStyle={{
          paddingTop: 32,
          paddingHorizontal: 24,
          paddingBottom: 16 + bottom,
        }}
        ListEmptyComponent={renderListState()}
        renderItem={({ item }) => renderAppointment(item)}
      />
    </Container>
  );
};

export default MyAppointments;
