import React from 'react';
import { Text } from 'react-native';
import {
  createNavigationContainerRef,
  NavigationContainer,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { render, screen, userEvent } from '@testing-library/react-native';

import AppointmentCreated from '..';
import type { AppStackParamList } from '../../../routes/types';

const Stack = createNativeStackNavigator<AppStackParamList>();
const DashboardScreen = () => <Text>Tela dashboard</Text>;

describe('AppointmentCreated', () => {
  it('mostra a data por extenso e volta ao Dashboard com reset', async () => {
    const user = userEvent.setup();
    const navigation = createNavigationContainerRef<AppStackParamList>();

    await render(
      <NavigationContainer ref={navigation}>
        <Stack.Navigator
          initialRouteName="AppointmentCreated"
          screenOptions={{ headerShown: false }}
        >
          <Stack.Screen name="Dashboard" component={DashboardScreen} />
          <Stack.Screen
            name="AppointmentCreated"
            component={AppointmentCreated}
            initialParams={{ date: new Date(2026, 11, 21, 10).getTime() }}
          />
        </Stack.Navigator>
      </NavigationContainer>,
    );

    expect(screen.getByText('Agendamento concluído')).toBeOnTheScreen();
    expect(
      screen.getByText('Segunda, dia 21 de dezembro de 2026 às 10:00h'),
    ).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Ok' }));

    expect(await screen.findByText('Tela dashboard')).toBeOnTheScreen();
    expect(navigation.getRootState()!.routes.map(r => r.name)).toEqual([
      'Dashboard',
    ]);
  });
});
