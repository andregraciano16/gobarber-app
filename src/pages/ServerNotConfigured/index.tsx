import React from 'react';
import Feather from '@expo/vector-icons/Feather';

import { Container, Description, Title } from './styles';

// Só aparece em versão final gerada sem endereço válido da API.
const ServerNotConfigured: React.FC = () => (
  <Container
    contentContainerStyle={{
      flexGrow: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 40,
      paddingVertical: 48,
    }}
  >
    <Feather name="alert-circle" size={80} color="#ff9000" />

    <Title accessibilityRole="header">App sem endereço do servidor</Title>
    <Description>
      Esta versão do app foi gerada sem um endereço válido do servidor e não
      pode ser usada. Instale uma versão atualizada ou avise quem enviou o app
      a você.
    </Description>
  </Container>
);

export default ServerNotConfigured;
