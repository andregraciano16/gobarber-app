import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import Dashboard from '../pages/Dashboard';
import Profile from '../pages/Profile';
import DeleteAccount from '../pages/DeleteAccount';
import CreateAppointment from '../pages/CreateAppointment';
import AppointmentCreated from '../pages/AppointmentCreated';
import MyAppointments from '../pages/MyAppointments';
import type { AppStackParamList } from './types';

const App = createNativeStackNavigator<AppStackParamList>();

const AppRoutes: React.FC = () => (
  <App.Navigator
    screenOptions={{
      headerShown: false,
      contentStyle: { backgroundColor: '#312e38' },
    }}
  >
    <App.Screen name="Dashboard" component={Dashboard} />
    <App.Screen name="CreateAppointment" component={CreateAppointment} />
    <App.Screen name="AppointmentCreated" component={AppointmentCreated} />
    <App.Screen name="Profile" component={Profile} />
    <App.Screen name="DeleteAccount" component={DeleteAccount} />
    <App.Screen name="MyAppointments" component={MyAppointments} />
  </App.Navigator>
);

export default AppRoutes;
