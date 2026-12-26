import React from 'react';
import { Alert } from 'react-native';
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

  describe('erros do login', () => {
    function axiosError(response?: { status: number; data?: unknown }) {
      return Object.assign(new Error('fail'), {
        isAxiosError: true,
        response,
      });
    }

    async function submitWithError(error: Error) {
      const alert = jest
        .spyOn(Alert, 'alert')
        .mockImplementation(() => undefined);
      alert.mockClear();
      mockSignIn.mockRejectedValue(error);
      const user = userEvent.setup();
      await renderSignIn();

      await user.type(
        screen.getByPlaceholderText('E-mail'),
        'joao@gobarber.com',
      );
      await user.type(screen.getByPlaceholderText('Senha'), '123456');
      await user.press(screen.getByRole('button', { name: 'Entrar' }));

      expect(alert).toHaveBeenCalledTimes(1);

      return alert;
    }

    it.each([
      [30, 'Tente novamente em 1 minuto.'],
      [61, 'Tente novamente em 2 minutos.'],
      [undefined, 'Tente novamente mais tarde.'],
    ])('429 com retryAfter %p', async (retryAfter, message) => {
      const alert = await submitWithError(
        axiosError({ status: 429, data: { retryAfter } }),
      );

      expect(alert).toHaveBeenCalledWith('Muitas tentativas', message);
    });

    it('401 mantém a mensagem de credenciais', async () => {
      const alert = await submitWithError(axiosError({ status: 401 }));

      expect(alert).toHaveBeenCalledWith(
        'Erro na autenticação',
        'Ocorreu um erro ao fazer login, cheque as credenciais',
      );
    });

    it('sem resposta do servidor avisa falha de conexão', async () => {
      const alert = await submitWithError(axiosError());

      expect(alert).toHaveBeenCalledWith(
        'Erro na autenticação',
        'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
      );
    });

    it('erro que não é do axios mantém a mensagem atual', async () => {
      const alert = await submitWithError(new Error('storage'));

      expect(alert).toHaveBeenCalledWith(
        'Erro na autenticação',
        'Ocorreu um erro ao fazer login, cheque as credenciais',
      );
    });
  });

  it('navega para a recuperação de senha sem e-mail', async () => {
    const user = userEvent.setup();
    await renderSignIn();

    await user.press(screen.getByText('Esqueci minha senha'));

    expect(navigation.navigate).toHaveBeenCalledWith('ForgotPassword', {
      email: '',
    });
  });

  it('leva o e-mail digitado, sem validar, para a recuperação', async () => {
    const user = userEvent.setup();
    await renderSignIn();

    await user.type(screen.getByPlaceholderText('E-mail'), 'joao@');
    await user.press(screen.getByText('Esqueci minha senha'));

    expect(navigation.navigate).toHaveBeenCalledWith('ForgotPassword', {
      email: 'joao@',
    });
    expect(screen.queryByText('Digite um e-mail válido')).toBeNull();
  });

  it('navega para o cadastro', async () => {
    const user = userEvent.setup();
    await renderSignIn();

    await user.press(screen.getByText('Criar uma conta'));

    expect(navigation.navigate).toHaveBeenCalledWith('SignUp');
  });

  it('mostra o link da Política de Privacidade', async () => {
    await renderSignIn();

    expect(
      screen.getByRole('link', { name: 'Política de Privacidade' }),
    ).toBeOnTheScreen();
  });
});
