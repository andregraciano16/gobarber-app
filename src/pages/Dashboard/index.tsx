import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Avatar from '../../components/Avatar';
import Button from '../../components/Button';
import { useAppointments } from '../../hooks/appointments';
import { useAuth } from '../../hooks/auth';
import api from '../../services/api';
import type { AppScreenProps } from '../../routes/types';
import type { Provider } from '../../types/provider';
import { toLocalDate } from '../../utils/date';
import {
  Container,
  Header,
  HeaderTitle,
  UserName,
  ProfileButton,
  ProvidersList,
  ProvidersListTitle,
  ProviderCard,
  ProviderInfo,
  ProviderName,
  ProviderMeta,
  ProviderMetaText,
  Message,
  CanceledNotice,
  CanceledNoticeText,
} from './styles';

const Dashboard: React.FC<AppScreenProps<'Dashboard'>> = ({ navigation }) => {
  const { user } = useAuth();
  const { top, bottom } = useSafeAreaInsets();

  // undefined = ainda não carregado.
  const [providers, setProviders] = useState<Provider[] | undefined>(undefined);
  const [hasError, setHasError] = useState(false);
  const lastRequestRef = useRef(0);

  // Cancelamento não se desfaz: numa falha, vale o último dado carregado,
  // menos os dias que já passaram.
  const { appointments } = useAppointments();
  const today = toLocalDate(new Date());
  const canceledCount =
    appointments?.filter(
      item => item.canceled_by_provider && item.local_date >= today,
    ).length ?? 0;

  const loadProviders = useCallback(async () => {
    lastRequestRef.current += 1;
    const request = lastRequestRef.current;

    setHasError(false);

    try {
      const response = await api.get<Provider[]>('/providers');

      if (request === lastRequestRef.current) {
        setProviders(response.data);
      }
    } catch {
      // Também no 401: a sessão pode continuar (troca de senha em andamento).
      if (request !== lastRequestRef.current) {
        return;
      }

      // Uma lista já carregada continua na tela se a atualização falhar.
      setProviders(current => (current?.length ? current : undefined));
      setHasError(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadProviders();

      return () => {
        // Descarta respostas que chegarem depois de sair da tela.
        lastRequestRef.current += 1;
      };
    }, [loadProviders]),
  );

  const renderListState = () => {
    if (hasError) {
      return (
        <>
          <Message>Não foi possível carregar os cabeleireiros.</Message>
          <Button onPress={loadProviders}>Tentar novamente</Button>
        </>
      );
    }

    if (!providers) {
      return (
        <ActivityIndicator
          accessibilityLabel="Carregando cabeleireiros"
          size="large"
          color="#999"
        />
      );
    }

    return <Message>Nenhum cabeleireiro disponível.</Message>;
  };

  return (
    <Container>
      <Header $topInset={top}>
        <HeaderTitle>
          Bem vindo, {'\n'}
          <UserName>{user?.name}</UserName>
        </HeaderTitle>
        <ProfileButton
          accessibilityRole="button"
          accessibilityLabel="Abrir perfil"
          onPress={() => navigation.navigate('Profile')}
        >
          <Avatar uri={user?.avatar_url} size={56} />
        </ProfileButton>
      </Header>

      <ProvidersList
        data={providers}
        keyExtractor={provider => provider.id}
        contentContainerStyle={{
          paddingTop: 32,
          paddingHorizontal: 24,
          paddingBottom: 16 + bottom,
        }}
        ListHeaderComponent={
          <>
            <Button
              style={{ marginTop: 0, marginBottom: canceledCount ? 12 : 32 }}
              onPress={() => navigation.navigate('MyAppointments')}
            >
              Meus agendamentos
            </Button>
            {canceledCount > 0 && (
              <CanceledNotice
                accessibilityRole="button"
                onPress={() => navigation.navigate('MyAppointments')}
              >
                <CanceledNoticeText>
                  {canceledCount === 1
                    ? '1 horário cancelado pelo cabeleireiro'
                    : `${canceledCount} horários cancelados por cabeleireiros`}
                </CanceledNoticeText>
              </CanceledNotice>
            )}
            <ProvidersListTitle>Cabeleireiros</ProvidersListTitle>
          </>
        }
        ListEmptyComponent={renderListState()}
        renderItem={({ item }) => (
          <ProviderCard
            accessibilityRole="button"
            accessibilityLabel={`${item.name}, 8h às 18h`}
            onPress={() =>
              navigation.navigate('CreateAppointment', { providerId: item.id })
            }
          >
            <Avatar uri={item.avatar_url} size={72} />

            <ProviderInfo>
              <ProviderName>{item.name}</ProviderName>
              <ProviderMeta>
                <Feather name="clock" size={14} color="#ff9000" />
                <ProviderMetaText>8h às 18h</ProviderMetaText>
              </ProviderMeta>
            </ProviderInfo>
          </ProviderCard>
        )}
      />
    </Container>
  );
};

export default Dashboard;
