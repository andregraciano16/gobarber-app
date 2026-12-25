import React from 'react';
import { render, screen } from '@testing-library/react-native';

import App from '../../../App';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual(
    '@react-native-async-storage/async-storage/jest/async-storage-mock',
  ),
);
jest.mock('expo-font', () => ({
  ...jest.requireActual('expo-font'),
  useFonts: () => [true, null],
}));
jest.mock('../../../services/api', () => ({
  ...jest.requireActual('../../../services/api'),
  API_URL: '',
}));

describe('ServerNotConfigured', () => {
  it('é a única tela do app quando não há endereço do servidor', async () => {
    await render(<App />);

    expect(
      screen.getByRole('header', { name: 'App sem endereço do servidor' }),
    ).toBeOnTheScreen();
    expect(screen.getByText(/Instale uma versão atualizada/)).toBeOnTheScreen();
    expect(screen.queryByText('Faça seu logon')).not.toBeOnTheScreen();
  });
});
