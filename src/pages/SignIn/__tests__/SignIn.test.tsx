import React from 'react';
import { render, screen, userEvent } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import SignIn from '..';
import type { AuthScreenProps } from '../../../routes/types';

const mockSignIn = jest.fn();

jest.mock('../../../hooks/auth', () => ({
  useAuth: () => ({
    user: undefined,
    loading: false,
    signIn: mockSignIn,
    signOut: jest.fn(),
  }),
}));

const navigation = { navigate: jest.fn(), goBack: jest.fn() };

async function renderSignIn() {
  const props = {
    navigation,
    route: { key: 'SignIn', name: 'SignIn' },
  } as unknown as AuthScreenProps<'SignIn'>;

  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 640 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <SignIn {...props} />
    </SafeAreaProvider>,
  );
}

describe('SignIn', () => {
  beforeEach(() => {
    mockSignIn.mockReset();
    navigation.navigate.mockReset();
  });

  it('renderiza o formulário de logon', async () => {
    await renderSignIn();

    expect(screen.getByText('Faça seu logon')).toBeOnTheScreen();
    expect(screen.getByPlaceholderText('E-mail')).toBeOnTheScreen();
    expect(screen.getByPlaceholderText('Senha')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeOnTheScreen();
  });

  it('não faz login e marca o campo com e-mail inválido', async () => {
    const user = userEvent.setup();
    await renderSignIn();

    await user.type(screen.getByPlaceholderText('E-mail'), 'email-invalido');
    await user.type(screen.getByPlaceholderText('Senha'), '123456');
    await user.press(screen.getByRole('button', { name: 'Entrar' }));

    expect(screen.getByTestId('input-email')).toHaveStyle({
      borderColor: '#c53030',
    });
    expect(screen.getByTestId('input-password')).not.toHaveStyle({
      borderColor: '#c53030',
    });
    expect(screen.getByText('Digite um e-mail válido')).toBeOnTheScreen();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it('chama signIn com credenciais válidas', async () => {
    const user = userEvent.setup();
    mockSignIn.mockResolvedValue(undefined);
    await renderSignIn();

    await user.type(screen.getByPlaceholderText('E-mail'), 'joao@gobarber.com');
    await user.type(screen.getByPlaceholderText('Senha'), '123456');
    await user.press(screen.getByRole('button', { name: 'Entrar' }));

    expect(mockSignIn).toHaveBeenCalledWith({
      email: 'joao@gobarber.com',
      password: '123456',
    });
  });

  it('navega para o cadastro', async () => {
    const user = userEvent.setup();
    await renderSignIn();

    await user.press(screen.getByText('Criar uma conta'));

    expect(navigation.navigate).toHaveBeenCalledWith('SignUp');
  });
});
