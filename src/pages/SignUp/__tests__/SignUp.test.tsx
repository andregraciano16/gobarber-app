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

import SignUp from '..';
import api from '../../../services/api';
import type { AuthScreenProps } from '../../../routes/types';

const navigation = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  isFocused: jest.fn(),
};

async function renderSignUp() {
  const props = {
    navigation,
    route: { key: 'SignUp', name: 'SignUp' },
  } as unknown as AuthScreenProps<'SignUp'>;

  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 640 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <SignUp {...props} />
    </SafeAreaProvider>,
  );
}

function axiosError(response?: { status: number; data?: unknown }) {
  return Object.assign(new Error('fail'), { isAxiosError: true, response });
}

describe('SignUp', () => {
  let alert: jest.SpyInstance;
  let post: jest.SpyInstance;

  beforeEach(() => {
    navigation.goBack.mockReset();
    navigation.isFocused.mockReset().mockReturnValue(true);
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    post = jest.spyOn(api, 'post').mockResolvedValue({ status: 200 });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const password = () => screen.getByPlaceholderText('Senha');
  const button = () => screen.getByRole('button', { name: 'Cadastrar' });

  async function fillForm(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByPlaceholderText('Nome'), 'João');
    await user.type(
      screen.getByPlaceholderText('E-mail'),
      'joao@gobarber.com',
    );
    await user.type(password(), '123456');
  }

  it('e-mail inválido marca o campo e não chama a API', async () => {
    const user = userEvent.setup();
    await renderSignUp();

    await user.type(screen.getByPlaceholderText('Nome'), 'João');
    await user.type(screen.getByPlaceholderText('E-mail'), 'email-invalido');
    await user.type(screen.getByPlaceholderText('Senha'), '123456');
    await user.press(screen.getByRole('button', { name: 'Cadastrar' }));

    expect(screen.getByTestId('input-email')).toHaveStyle({
      borderColor: '#c53030',
    });
    expect(screen.getByTestId('input-name')).not.toHaveStyle({
      borderColor: '#c53030',
    });
    expect(post).not.toHaveBeenCalled();
  });

  it('cadastra, avisa e volta', async () => {
    const user = userEvent.setup();
    await renderSignUp();
    await fillForm(user);

    await user.press(button());

    expect(post).toHaveBeenCalledWith('/users', {
      name: 'João',
      email: 'joao@gobarber.com',
      password: '123456',
    });
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith(
      'Cadastro realizado com sucesso!',
      'Você já pode fazer login na aplicação.',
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
      'e-mail repetido',
      axiosError({
        status: 400,
        data: { message: 'Email address already used. ' },
      }),
      'Erro no cadastro',
      'Este e-mail já tem cadastro. Entre na sua conta ou use Esqueci minha senha.',
    ],
    [
      '400 de outra causa',
      axiosError({ status: 400, data: { message: 'Validation failed' } }),
      'Erro no cadastro',
      'Ocorreu um erro ao fazer cadastro, tente novamente',
    ],
    [
      '500',
      axiosError({ status: 500 }),
      'Erro no cadastro',
      'Ocorreu um erro ao fazer cadastro, tente novamente',
    ],
    [
      'sem conexão',
      axiosError(),
      'Erro no cadastro',
      'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
    ],
  ])(
    'erro %s avisa e mantém a tela e os dados',
    async (_, error, title, message) => {
      post.mockRejectedValue(error);
      const user = userEvent.setup();
      await renderSignUp();
      await fillForm(user);

      await user.press(button());

      expect(alert).toHaveBeenCalledTimes(1);
      expect(alert).toHaveBeenCalledWith(title, message);
      expect(navigation.goBack).not.toHaveBeenCalled();
      expect(screen.getByPlaceholderText('Nome').props.value).toBe('João');
      expect(screen.getByPlaceholderText('E-mail').props.value).toBe(
        'joao@gobarber.com',
      );
      expect(password().props.value).toBe('123456');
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
    await renderSignUp();
    await fillForm(user);

    // Os dois envios no mesmo ciclo, antes de o botão ser desabilitado.
    await act(async () => {
      fireEvent(password(), 'submitEditing');
      fireEvent(password(), 'submitEditing');
    });

    const sending = screen.getByRole('button', { name: 'Enviando...' });
    expect(sending).toBeDisabled();
    expect(sending).toBeBusy();

    await user.press(sending);
    await fireEvent(password(), 'submitEditing');

    expect(post).toHaveBeenCalledTimes(1);

    await act(async () => resolve({ status: 200 }));

    expect(alert).toHaveBeenCalledTimes(1);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['sucesso', false],
    ['erro', true],
  ])(
    'saiu da tela durante o envio: %s não avisa nem navega',
    async (_, fails) => {
      let settle!: () => void;
      post.mockReturnValue(
        new Promise((done, fail) => {
          settle = () => (fails ? fail(axiosError()) : done({ status: 200 }));
        }),
      );
      const user = userEvent.setup();
      await renderSignUp();
      await fillForm(user);

      await user.press(button());
      navigation.isFocused.mockReturnValue(false);
      await act(async () => settle());

      expect(alert).not.toHaveBeenCalled();
      expect(navigation.goBack).not.toHaveBeenCalled();
    },
  );

  it('"Voltar para logon" volta', async () => {
    const user = userEvent.setup();
    await renderSignUp();

    await user.press(screen.getByText('Voltar para logon'));

    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  async function submitWithName(name: string) {
    const user = userEvent.setup();
    await renderSignUp();
    await fillForm(user);
    await fireEvent.changeText(screen.getByPlaceholderText('Nome'), name);
    await user.press(button());
  }

  it('nome com 100 caracteres, sem contar os espaços das pontas, é enviado', async () => {
    await submitWithName(` ${'a'.repeat(100)} `);

    expect(post).toHaveBeenCalledWith(
      '/users',
      expect.objectContaining({ name: 'a'.repeat(100) }),
    );
  });

  it('nome com 101 caracteres mostra a mensagem e não envia', async () => {
    await submitWithName('a'.repeat(101));

    expect(screen.getByText('No máximo 100 caracteres')).toBeOnTheScreen();
    expect(post).not.toHaveBeenCalled();
  });

  it('mostra o link da Política de Privacidade', async () => {
    await renderSignUp();

    expect(
      screen.getByRole('link', { name: 'Saiba como usamos seus dados na Política de Privacidade.' }),
    ).toBeOnTheScreen();
  });
});
