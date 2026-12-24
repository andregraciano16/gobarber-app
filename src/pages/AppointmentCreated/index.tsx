import React from 'react';
import Feather from '@expo/vector-icons/Feather';

import Button from '../../components/Button';
import type { AppScreenProps } from '../../routes/types';
import { formatFullDate } from '../../utils/date';
import { ButtonWrapper, Container, Description, Title } from './styles';

const AppointmentCreated: React.FC<AppScreenProps<'AppointmentCreated'>> = ({
  navigation,
  route,
}) => {
  const date = new Date(route.params.date);

  return (
    <Container>
      <Feather name="check" size={80} color="#04d361" />

      <Title>Agendamento concluído</Title>
      {Number.isNaN(date.getTime()) ? null : (
        <Description>{formatFullDate(date)}</Description>
      )}

      <ButtonWrapper>
        <Button
          onPress={() =>
            navigation.reset({ index: 0, routes: [{ name: 'Dashboard' }] })
          }
        >
          Ok
        </Button>
        <Button
          onPress={() =>
            // Voltar leva à tela inicial, nunca ao sucesso nem ao formulário.
            navigation.reset({
              index: 1,
              routes: [{ name: 'Dashboard' }, { name: 'MyAppointments' }],
            })
          }
        >
          Ver meus agendamentos
        </Button>
      </ButtonWrapper>
    </Container>
  );
};

export default AppointmentCreated;
