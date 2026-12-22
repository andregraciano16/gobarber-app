import React from 'react';
import { Alert } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import ForgotPassword from '..';
import api from '../../../services/api';
import type { AuthScreenProps } from '../../../routes/types';

const navigation = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  isFocused: jest.fn(),
};

async function renderForgotPassword(params?: { email?: string }) {
  const props = {
    navigation,
    route: { key: 'ForgotPassword', name: 'ForgotPassword', params },
  } as unknown as AuthScreenProps<'ForgotPassword'>;

  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 640 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <ForgotPassword {...props} />
    </SafeAreaProvider>,
  );
}

function axiosError(response?: { status: number; data?: unknown }) {
  return Object.assign(new Error('fail'), { isAxiosError: true, response });
}

describe('ForgotPassword', () => {
  let alert: jest.SpyInstance;
  let post: jest.SpyInstance;

  beforeEach(() => {
    navigation.goBack.mockReset();
    navigation.isFocused.mockReset().mockReturnValue(true);
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    post = jest.spyOn(api, 'post').mockResolvedValue({ status: 204 });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const email = () => screen.getByPlaceholderText('E-mail');
  const button = () => screen.getByRole('button', { name: 'Recuperar' });

  it('vem com o campo vazio sem e-mail no parâmetro', async () => {
    await renderForgotPassword();

    expect(screen.getByText('Recupere sua senha')).toBeOnTheScreen();
    expect(email().props.value).toBe('');
  });

  it('vem com o e-mail do parâmetro preenchido', async () => {
    await renderForgotPassword({ email: 'joao@gobarber.com' });

    expect(email().props.value).toBe('joao@gobarber.com');
  });

  it.each([
    ['', 'E-mail obrigatório'],
    ['email-invalido', 'Digite um e-mail válido'],
  ])('e-mail %p não chama a API', async (value, message) => {
    const user = userEvent.setup();
    await renderForgotPassword({ email: value });

    await user.press(button());

    expect(screen.getByText(message)).toBeOnTheScreen();
    expect(post).not.toHaveBeenCalled();
  });

  it('envia o e-mail sem espaços, avisa sem revelar a conta e volta', async () => {
    const user = userEvent.setup();
    await renderForgotPassword();

    await user.type(email(), '  joao@gobarber.com ');
    await user.press(button());

    expect(post).toHaveBeenCalledWith('/password/forgot', {
      email: 'joao@gobarber.com',
    });
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith(
      'E-mail de recuperação de senha',
      expect.stringMatching(
        /^Se o e-mail estiver cadastrado, enviaremos um link de recuperação.*navegador.*nova senha/,
      ),
    );
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      '429',
      axiosError({ status: 429, data: { retryAfter: 120 } }),
      'Muitas tentativas',
      'Tente novamente em 2 minutos.',
    ],
    [
      'sem conexão',
      axiosError(),
      'Erro na recuperação de senha',
      'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
    ],
    [
      '500',
      axiosError({ status: 500 }),
      'Erro na recuperação de senha',
      'Ocorreu um erro ao pedir a recuperação de senha, tente novamente',
    ],
  ])(
    'erro %s avisa e mantém a tela e o e-mail',
    async (_, error, title, message) => {
      post.mockRejectedValue(error);
      const user = userEvent.setup();
      await renderForgotPassword({ email: 'joao@gobarber.com' });

      await user.press(button());

      expect(alert).toHaveBeenCalledTimes(1);
      expect(alert).toHaveBeenCalledWith(title, message);
      expect(navigation.goBack).not.toHaveBeenCalled();
      expect(email().props.value).toBe('joao@gobarber.com');
      expect(button()).toBeEnabled();

      // A trava é liberada: dá para tentar de novo.
      await user.press(button());

      expect(post).toHaveBeenCalledTimes(2);
    },
  );

  it('Enter e toques durante o envio fazem um POST só', async () => {
    let resolve!: (value: unknown) => void;
    post.mockReturnValue(new Promise(done => (resolve = done)));
    const user = userEvent.setup();
    await renderForgotPassword({ email: 'joao@gobarber.com' });

    // Os dois envios no mesmo ciclo, antes de o botão ser desabilitado.
    await act(async () => {
      fireEvent(email(), 'submitEditing');
      fireEvent(email(), 'submitEditing');
    });

    const sending = screen.getByRole('button', { name: 'Enviando...' });
    expect(sending).toBeDisabled();
    expect(sending).toBeBusy();

    await user.press(sending);
    await fireEvent(email(), 'submitEditing');

    expect(post).toHaveBeenCalledTimes(1);

    await act(async () => resolve({ status: 204 }));

    expect(alert).toHaveBeenCalledTimes(1);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['sucesso', false],
    ['erro', true],
  ])(
    'tela fechada durante o envio: %s não avisa nem navega',
    async (_, fails) => {
      let settle!: () => void;
      post.mockReturnValue(
        new Promise((done, fail) => {
          settle = () => (fails ? fail(axiosError()) : done({ status: 204 }));
        }),
      );
      const user = userEvent.setup();
      await renderForgotPassword({ email: 'joao@gobarber.com' });

      await user.press(button());
      navigation.isFocused.mockReturnValue(false);
      await act(async () => settle());

      expect(alert).not.toHaveBeenCalled();
      expect(navigation.goBack).not.toHaveBeenCalled();
    },
  );

  it('"Voltar para logon" volta', async () => {
    const user = userEvent.setup();
    await renderForgotPassword();

    await user.press(screen.getByText('Voltar para logon'));

    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });
});
