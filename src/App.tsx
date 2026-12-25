import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AppProvider from './hooks';
import ServerNotConfigured from './pages/ServerNotConfigured';
import Routes from './routes';
import { API_URL } from './services/api';

const navigationTheme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: '#312e38' },
};

const App: React.FC = () => {
  const [fontsLoaded, fontError] = useFonts({
    'RobotoSlab-Regular': require('../assets/fonts/RobotoSlab-Regular.ttf'),
    'RobotoSlab-Medium': require('../assets/fonts/RobotoSlab-Medium.ttf'),
  });

  if (!fontsLoaded && !fontError) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: '#312e38',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <ActivityIndicator size="large" color="#999" />
      </View>
    );
  }

  // Fora do AuthProvider: sem servidor não há sessão a restaurar.
  if (!API_URL) {
    return (
      <>
        <StatusBar style="light" />
        <ServerNotConfigured />
      </>
    );
  }

  return (
    <SafeAreaProvider>
      <NavigationContainer theme={navigationTheme}>
        <StatusBar style="light" />
        <AppProvider>
          <View style={{ flex: 1, backgroundColor: '#312e38' }}>
            <Routes />
          </View>
        </AppProvider>
      </NavigationContainer>
    </SafeAreaProvider>
  );
};

export default App;
