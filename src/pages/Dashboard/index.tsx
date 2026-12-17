import React, { useCallback, useEffect, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '../../hooks/auth';
import api from '../../services/api';
import type { AppScreenProps } from '../../routes/types';
import {
  Container,
  Header,
  HeaderTitle,
  UserName,
  ProfileButton,
  UserAvatar,
  ProvidersList,
} from './styles';

export interface Provider {
  id: string;
  name: string;
  avatar_url: string;
}

const Dashboard: React.FC<AppScreenProps<'Dashboard'>> = () => {
  const { signOut, user } = useAuth();
  const { top } = useSafeAreaInsets();

  const [providers, setProviders] = useState<Provider[]>([]);

  const navigateToProfile = useCallback(() => {
    // Comportamento original mantido: o botão de perfil faz logout.
    // A navegação para 'Profile' fica para quando a tela existir (Fase 5).
    signOut();
  }, [signOut]);

  useEffect(() => {
    api
      .get<Provider[]>('/providers')
      .then(response => setProviders(response.data))
      .catch(() => setProviders([]));
  }, []);

  return (
    <Container>
      <Header $topInset={top}>
        <HeaderTitle>
          Bem vindo, {'\n'}
          <UserName>{user?.name}</UserName>
        </HeaderTitle>
        <ProfileButton onPress={navigateToProfile}>
          <UserAvatar source={{ uri: user?.avatar_url }} />
        </ProfileButton>
      </Header>

      <ProvidersList
        data={providers}
        keyExtractor={provider => provider.id}
        renderItem={({ item }) => <UserName>{item.name}</UserName>}
      />
    </Container>
  );
};

export default Dashboard;
