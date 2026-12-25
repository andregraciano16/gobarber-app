import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { isAxiosError } from 'axios';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Avatar from '../../components/Avatar';
import Button from '../../components/Button';
import { useAuth } from '../../hooks/auth';
import api, {
  isUnauthorized,
  tooManyAttemptsMessage,
} from '../../services/api';
import type { AppScreenProps } from '../../routes/types';
import type { Provider } from '../../types/provider';
import { addMonths, formatFullDate } from '../../utils/date';
import Calendar, { type DayAvailability } from './Calendar';
import Hours, { type HourAvailability } from './Hours';
import {
  Container,
  Footer,
  Header,
  HeaderTitle,
  IconButton,
  Message,
  ProviderItem,
  ProviderItemName,
  ProvidersContainer,
  Section,
  SectionTitle,
} from './styles';

interface LoadState<T> {
  key: string;
  data?: T;
  error?: boolean;
}

const BOOKING_ERRORS: Record<string, string> = {
  'This appointment is already booked':
    'Este horário acabou de ser reservado. Escolha outro.',
  'You already have an appointment at this time':
    'Você já tem um agendamento neste horário. Escolha outro.',
  "You can't create appointment with yourself":
    'Você não pode agendar consigo mesmo.',
  // A API envia este texto com erro de digitação e espaço final.
  "You cant't create an appointment on a past date.":
    'Este horário já passou. Escolha outro.',
};

const GENERIC_ERROR = 'Não foi possível criar o agendamento. Tente novamente.';
const PROVIDER_UNAVAILABLE =
  'Este cabeleireiro não está mais disponível. Escolha outro.';
const NETWORK_ERROR =
  'Não foi possível confirmar o agendamento por falha de conexão. Ele pode ter sido criado: confira os horários antes de tentar de novo.';

/** O cabeleireiro deixou de existir com a tela aberta. */
function isProviderNotFound(error: unknown, status: number): boolean {
  return (
    isAxiosError(error) &&
    error.response?.status === status &&
    (error.response.data as { message?: unknown } | undefined)?.message ===
      'Provider not found'
  );
}

/** Instante enviado pela API; NaN se faltar ou for inválido. */
function slotInstant(
  hours: HourAvailability[] | undefined,
  hour: number,
): number {
  return new Date(
    hours?.find(item => item.hour === hour)?.date ?? '',
  ).getTime();
}

function bookingErrorMessage(error: unknown): string {
  if (isAxiosError(error) && error.response?.status === 400) {
    const message = (error.response.data as { message?: unknown } | undefined)
      ?.message;

    return (
      (typeof message === 'string' && BOOKING_ERRORS[message.trim()]) ||
      GENERIC_ERROR
    );
  }

  return isAxiosError(error) && !error.response ? NETWORK_ERROR : GENERIC_ERROR;
}

const CreateAppointment: React.FC<AppScreenProps<'CreateAppointment'>> = ({
  navigation,
  route,
}) => {
  const { user } = useAuth();
  const { top, bottom } = useSafeAreaInsets();

  // Cada resultado guarda a chave da requisição: resultado de outra chave
  // (seleção anterior) é ignorado, e não é preciso zerar estado em efeitos.
  const [providersState, setProvidersState] = useState<
    LoadState<Provider[]> | undefined
  >();
  const [providersNonce, setProvidersNonce] = useState(0);

  const [providerId, setProviderId] = useState(route.params.providerId);
  // Removidos não voltam: saem da lista mesmo que a recarga ainda os traga.
  const [removedIds, setRemovedIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const unavailable = removedIds.has(providerId);
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  });
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [selectedHour, setSelectedHour] = useState<number | null>(null);

  const [monthState, setMonthState] = useState<
    LoadState<DayAvailability[]> | undefined
  >();
  const [monthNonce, setMonthNonce] = useState(0);

  const [dayState, setDayState] = useState<
    LoadState<HourAvailability[]> | undefined
  >();
  const [dayNonce, setDayNonce] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const { year, month } = cursor;

  const providersKey = `${providersNonce}`;
  const monthKey = `${providerId}|${year}|${month}|${monthNonce}`;
  const dayKey = `${providerId}|${year}|${month}|${selectedDay}|${dayNonce}`;

  const providersCurrent =
    providersState?.key === providersKey ? providersState : undefined;
  const monthCurrent = monthState?.key === monthKey ? monthState : undefined;
  const dayCurrent = dayState?.key === dayKey ? dayState : undefined;

  const providers = providersCurrent?.data?.filter(
    provider => !removedIds.has(provider.id),
  );
  const noProviders = providers?.length === 0;
  const providersError = providersCurrent?.error ?? false;
  const monthData = unavailable ? undefined : monthCurrent?.data;
  const monthError = !unavailable && (monthCurrent?.error ?? false);
  const dayData = dayCurrent?.data;
  const dayError = dayCurrent?.error ?? false;

  const removeProvider = useCallback((id: string) => {
    setRemovedIds(current => new Set(current).add(id));
    setSelectedDay(null);
    setSelectedHour(null);
    setProvidersNonce(current => current + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    api
      .get<Provider[]>('/providers')
      .then(response => {
        if (!cancelled) {
          setProvidersState({ key: providersKey, data: response.data });
        }
      })
      .catch(() => {
        // Também no 401: a sessão pode continuar (troca de senha em andamento)
        // e a tela precisa oferecer nova tentativa.
        if (!cancelled) {
          setProvidersState({ key: providersKey, error: true });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [providersKey]);

  useEffect(() => {
    if (unavailable) {
      return undefined;
    }

    let cancelled = false;

    api
      .get<DayAvailability[]>(`/providers/${providerId}/month-availability`, {
        params: { month, year },
      })
      .then(response => {
        if (cancelled) {
          return;
        }

        setMonthState({ key: monthKey, data: response.data });
        // O dia escolhido só se mantém se continuar disponível.
        setSelectedDay(current =>
          current !== null &&
          !response.data.some(item => item.day === current && item.available)
            ? null
            : current,
        );
      })
      .catch(error => {
        if (cancelled) {
          return;
        }

        if (isProviderNotFound(error, 404)) {
          removeProvider(providerId);
          return;
        }

        // Também no 401: a sessão pode continuar (troca de senha em andamento)
        // e a tela precisa oferecer nova tentativa.
        setMonthState({ key: monthKey, error: true });
      });

    return () => {
      cancelled = true;
    };
  }, [providerId, year, month, monthKey, unavailable, removeProvider]);

  useEffect(() => {
    if (selectedDay === null) {
      return undefined;
    }

    let cancelled = false;

    api
      .get<HourAvailability[]>(`/providers/${providerId}/day-availability`, {
        params: { day: selectedDay, month, year },
      })
      .then(response => {
        if (!cancelled) {
          setDayState({ key: dayKey, data: response.data });
        }
      })
      .catch(error => {
        if (cancelled) {
          return;
        }

        if (isProviderNotFound(error, 404)) {
          removeProvider(providerId);
          return;
        }

        // Também no 401: a sessão pode continuar (troca de senha em andamento)
        // e a tela precisa oferecer nova tentativa.
        setDayState({ key: dayKey, error: true });
      });

    return () => {
      cancelled = true;
    };
  }, [providerId, year, month, selectedDay, dayKey, removeProvider]);

  const selectProvider = useCallback(
    (id: string) => {
      if (submittingRef.current || id === providerId) {
        return;
      }

      setProviderId(id);
      setSelectedHour(null);
    },
    [providerId],
  );

  const changeMonth = useCallback((delta: number) => {
    if (submittingRef.current) {
      return;
    }

    setCursor(current => addMonths(current.year, current.month, delta));
    setSelectedDay(null);
    setSelectedHour(null);
  }, []);

  const selectDay = useCallback((day: number) => {
    if (submittingRef.current) {
      return;
    }

    setSelectedDay(day);
    setSelectedHour(null);
  }, []);

  const selectHour = useCallback((hour: number) => {
    if (!submittingRef.current) {
      setSelectedHour(hour);
    }
  }, []);

  const handleSubmit = useCallback(async () => {
    if (
      submittingRef.current ||
      !providerId ||
      selectedDay === null ||
      selectedHour === null
    ) {
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    // Dia e hora escolhidos, como relógio da barbearia: serve para exibir
    // sem conversão de fuso. O instante a enviar vem da API.
    const chosen = new Date(year, month - 1, selectedDay, selectedHour);
    const instant = slotInstant(dayData, selectedHour);
    // Reserva para API sem `date`: o cálculo no fuso do aparelho.
    const date = Number.isNaN(instant) ? chosen : new Date(instant);

    try {
      await api.post('/appointments', {
        providerId,
        date: date.toISOString(),
      });

      // Se a pessoa saiu da tela durante o envio, o reset a arrancaria da tela
      // atual: só avisa.
      if (!navigation.isFocused()) {
        Alert.alert('Agendamento concluído', formatFullDate(chosen));

        return;
      }

      // reset: voltar nunca leva ao formulário.
      navigation.reset({
        index: 1,
        routes: [
          { name: 'Dashboard' },
          { name: 'AppointmentCreated', params: { date: chosen.getTime() } },
        ],
      });
    } catch (error) {
      const blocked = tooManyAttemptsMessage(error);

      if (blocked) {
        // Nada foi criado: a escolha fica para tentar mais tarde.
        Alert.alert('Muitas tentativas', blocked);
      } else if (isProviderNotFound(error, 400)) {
        removeProvider(providerId);
        Alert.alert('Erro no agendamento', PROVIDER_UNAVAILABLE);
      } else if (!isUnauthorized(error)) {
        Alert.alert('Erro no agendamento', bookingErrorMessage(error));
        setSelectedHour(null);
        setDayNonce(current => current + 1);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }, [
    navigation,
    providerId,
    selectedDay,
    selectedHour,
    year,
    month,
    dayData,
    removeProvider,
  ]);

  const today = new Date();
  const isToday =
    year === today.getFullYear() &&
    month === today.getMonth() + 1 &&
    selectedDay === today.getDate();
  const isPastHour = (hour: number) => {
    const instant = slotInstant(dayData, hour);

    return Number.isNaN(instant)
      ? isToday && hour <= today.getHours()
      : instant <= today.getTime();
  };

  const renderProviders = () => {
    if (providersError) {
      return (
        <Section>
          <Message>Não foi possível carregar os cabeleireiros.</Message>
          <Button onPress={() => setProvidersNonce(current => current + 1)}>
            Tentar novamente
          </Button>
        </Section>
      );
    }

    if (!providers) {
      return (
        <ActivityIndicator
          accessibilityLabel="Carregando cabeleireiros"
          color="#999"
        />
      );
    }

    if (noProviders) {
      return <Message>Nenhum cabeleireiro disponível.</Message>;
    }

    // O escolhido no Dashboard vem primeiro, para não ficar fora da área visível.
    const isInitial = (provider: Provider) =>
      provider.id === route.params.providerId;
    const sortedProviders = [
      ...providers.filter(isInitial),
      ...providers.filter(provider => !isInitial(provider)),
    ];

    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 24 }}
      >
        {sortedProviders.map(provider => {
          const selected = provider.id === providerId;

          return (
            <ProviderItem
              key={provider.id}
              accessibilityRole="button"
              accessibilityLabel={provider.name}
              accessibilityState={{ selected, disabled: submitting }}
              disabled={submitting}
              $selected={selected}
              onPress={() => selectProvider(provider.id)}
            >
              <Avatar uri={provider.avatar_url} size={32} />
              <ProviderItemName $selected={selected}>
                {provider.name}
              </ProviderItemName>
            </ProviderItem>
          );
        })}
      </ScrollView>
    );
  };

  const renderHours = () => {
    if (selectedDay === null) {
      return <Message>Escolha um dia para ver os horários.</Message>;
    }

    if (dayError) {
      return (
        <>
          <Message>Não foi possível carregar os horários.</Message>
          <Button onPress={() => setDayNonce(current => current + 1)}>
            Tentar novamente
          </Button>
        </>
      );
    }

    if (!dayData) {
      return (
        <ActivityIndicator
          accessibilityLabel="Carregando horários"
          color="#999"
        />
      );
    }

    if (!dayData.some(item => item.available && !isPastHour(item.hour))) {
      return <Message>Nenhum horário disponível neste dia.</Message>;
    }

    return (
      <Hours
        hours={dayData}
        selectedHour={selectedHour}
        isPast={isPastHour}
        locked={submitting}
        onSelect={selectHour}
      />
    );
  };

  return (
    <Container>
      <Header $topInset={top}>
        <IconButton
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          disabled={submitting}
          onPress={() => navigation.goBack()}
        >
          <Feather name="chevron-left" size={24} color="#999591" />
        </IconButton>
        <HeaderTitle>Cabeleireiros</HeaderTitle>
        <Avatar uri={user?.avatar_url} size={56} />
      </Header>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 16 + bottom }}
        keyboardShouldPersistTaps="handled"
      >
        <ProvidersContainer>
          {renderProviders()}
          {unavailable && !noProviders && (
            <Message accessibilityLiveRegion="polite">
              {PROVIDER_UNAVAILABLE}
            </Message>
          )}
        </ProvidersContainer>

        <Section>
          <SectionTitle>Escolha a data</SectionTitle>
          {monthError ? (
            <>
              <Message>Não foi possível carregar o calendário.</Message>
              <Button onPress={() => setMonthNonce(current => current + 1)}>
                Tentar novamente
              </Button>
            </>
          ) : null}
          <Calendar
            year={year}
            month={month}
            today={today}
            availability={monthError ? undefined : monthData}
            selectedDay={selectedDay}
            locked={submitting}
            onChangeMonth={changeMonth}
            onSelectDay={selectDay}
          />
        </Section>

        <Section>
          <SectionTitle>Escolha o horário</SectionTitle>
          {renderHours()}
        </Section>

        <Footer>
          <Button
            onPress={handleSubmit}
            disabled={
              submitting ||
              !providerId ||
              unavailable ||
              noProviders ||
              selectedDay === null ||
              selectedHour === null
            }
          >
            Agendar
          </Button>
        </Footer>
      </ScrollView>
    </Container>
  );
};

export default CreateAppointment;
