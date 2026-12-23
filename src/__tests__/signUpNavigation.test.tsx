import React from 'react';
import { Alert } from 'react-native';
import { act, render, screen, userEvent } from '@testing-library/react-native';
import {
  NavigationContainer,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AuthRoutes from '../routes/auth.routes';
import { AuthProvider } from '../hooks/auth';
import api from '../services/api';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const ref = createNavigationContainerRef();
const stack = () => ref.getRootState()!.routes.map(route => route.name);

afterEach(() => jest.restoreAllMocks());

it('sair durante o envio e voltar: formulário vazio, botão liberado e sem aviso', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  let finish!: (value: unknown) => void;
  jest
    .spyOn(api, 'post')
    .mockReturnValue(new Promise(resolve => (finish = resolve)));
  const user = userEvent.setup();

  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 640 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <NavigationContainer ref={ref}>
        <AuthProvider>
          <AuthRoutes />
        </AuthProvider>
      </NavigationContainer>
    </SafeAreaProvider>,
  );

  await user.press(screen.getByText('Criar uma conta'));
  await user.type(screen.getByPlaceholderText('Nome'), 'João');
  await user.type(
    screen.getAllByPlaceholderText('E-mail').at(-1)!,
    'joao@example.com',
  );
  await user.type(screen.getAllByPlaceholderText('Senha').at(-1)!, '123456');
  await user.press(screen.getByRole('button', { name: 'Cadastrar' }));

  await user.press(screen.getByText('Voltar para logon'));
  expect(stack()).toEqual(['SignIn']);

  await user.press(screen.getByText('Criar uma conta'));
  await act(async () => finish({ status: 200 }));

  expect(stack()).toEqual(['SignIn', 'SignUp']);
  expect(screen.getByPlaceholderText('Nome').props.value).toBe('');
  expect(screen.getByRole('button', { name: 'Cadastrar' })).toBeEnabled();
  expect(alert).not.toHaveBeenCalled();
});
