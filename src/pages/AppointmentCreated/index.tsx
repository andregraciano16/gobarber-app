import React from 'react';
import { Text, View } from 'react-native';

import type { AppScreenProps } from '../../routes/types';

// Placeholder: tela ainda não implementada (Fase 5).
const AppointmentCreated: React.FC<AppScreenProps<'AppointmentCreated'>> = () => (
  <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
    <Text style={{ color: '#f4ede8', fontFamily: 'RobotoSlab-Regular' }}>
      Agendamento criado
    </Text>
  </View>
);

export default AppointmentCreated;
