import React from 'react';
import { Alert, type AlertButton, Linking } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';

import Profile from '..';
import api from '../../../services/api';
import type { AppScreenProps } from '../../../routes/types';

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

const mockUpdateUser = jest.fn();
const mockSignOut = jest.fn();
const mockSavePassword = jest.fn();
const mockFinishPassword = jest.fn();
const mockStartPasswordChange = jest.fn(() => ({
  save: mockSavePassword,
  finish: mockFinishPassword,
}));

const initialUser = {
  id: '1',
  name: 'João',
  email: 'joao@gobarber.com',
  avatar_url: null as string | null,
};
// Sessão simulada: updateUser troca o usuário e re-renderiza, como o provider.
const mockAuth = {
  user: initialUser,
  listeners: new Set<() => void>(),
};

jest.mock('../../../hooks/auth', () => ({
  useAuth: () => {
    const { useSyncExternalStore } = jest.requireActual('react');

    useSyncExternalStore(
      (listener: () => void) => {
        mockAuth.listeners.add(listener);

        return () => mockAuth.listeners.delete(listener);
      },
      () => mockAuth.user,
    );

    return {
      user: mockAuth.user,
      updateUser: mockUpdateUser,
      signOut: mockSignOut,
      startPasswordChange: mockStartPasswordChange,
    };
  },
}));

function setSessionUser(next: typeof initialUser) {
  mockAuth.user = next;
  mockAuth.listeners.forEach(listener => listener());
}

const picker = jest.mocked(ImagePicker);
const navigation = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  isFocused: jest.fn(() => true),
};
const savedUser = {
  id: '1',
  name: 'João',
  email: 'novo@gobarber.com',
  avatar_url: 'a.jpg',
};

function axiosError(status: number, message?: string) {
  return Object.assign(new Error('fail'), {
    isAxiosError: true,
    response: { status, data: { message } },
  });
}

async function renderProfile() {
  const props = {
    navigation,
    route: { key: 'Profile', name: 'Profile' },
  } as unknown as AppScreenProps<'Profile'>;

  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 640 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <Profile {...props} />
    </SafeAreaProvider>,
  );
}

function lastAlertButtons(): AlertButton[] {
  const calls = jest.mocked(Alert.alert).mock.calls;

  return calls[calls.length - 1][2] ?? [];
}

async function chooseSource(label: 'Câmera' | 'Galeria') {
  const user = userEvent.setup();

  await user.press(
    screen.getByRole('button', { name: 'Trocar foto de perfil' }),
  );
  await act(async () => {
    await lastAlertButtons()
      .find(b => b.text === label)
      ?.onPress?.();
  });
}

const validAsset = {
  uri: 'file:///foto.jpg',
  width: 100,
  height: 100,
  mimeType: 'image/jpeg',
  fileSize: 1000,
};

describe('Profile', () => {
  let put: jest.SpyInstance;
  let patch: jest.SpyInstance;
  let get: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.user = initialUser;
    get = jest.spyOn(api, 'get').mockResolvedValue({
      data: { id: '1', name: 'João', email: 'joao@gobarber.com' },
    });
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    put = jest.spyOn(api, 'put').mockResolvedValue({ data: savedUser });
    patch = jest.spyOn(api, 'patch').mockResolvedValue({ data: savedUser });
    mockUpdateUser.mockResolvedValue(undefined);
    mockSignOut.mockResolvedValue(undefined);
    mockSavePassword.mockResolvedValue(undefined);
  });

  describe('troca de senha e sessão', () => {
    async function submitNewPassword() {
      const user = userEvent.setup();
      await renderProfile();

      await user.type(screen.getByPlaceholderText('Senha atual'), '123456');
      await user.type(screen.getByPlaceholderText('Nova senha'), 'abcdef');
      await user.type(screen.getByPlaceholderText('Confirmar senha'), 'abcdef');
      await user.press(
        screen.getByRole('button', { name: 'Confirmar mudanças' }),
      );
    }

    it.each([
      ['com token', { ...savedUser, token: 'novo' }],
      ['sem token (API atual)', savedUser],
    ])('salva pela troca de senha, %s, e a encerra depois', async (_, data) => {
      put.mockResolvedValue({ data });

      await submitNewPassword();

      await waitFor(() => expect(mockFinishPassword).toHaveBeenCalledTimes(1));
      expect(mockStartPasswordChange).toHaveBeenCalledTimes(1);
      expect(mockStartPasswordChange.mock.invocationCallOrder[0]).toBeLessThan(
        put.mock.invocationCallOrder[0],
      );
      expect(mockSavePassword).toHaveBeenCalledWith(data);
      expect(mockSavePassword.mock.invocationCallOrder[0]).toBeLessThan(
        mockFinishPassword.mock.invocationCallOrder[0],
      );
      expect(mockUpdateUser).not.toHaveBeenCalled();
      expect(Alert.alert).toHaveBeenCalledWith('Perfil atualizado com sucesso!');
    });

    it.each([401, 400, 500])('encerra a troca quando o PUT falha com %p', async status => {
      put.mockRejectedValue(axiosError(status));

      await submitNewPassword();

      await waitFor(() => expect(mockFinishPassword).toHaveBeenCalledTimes(1));
      expect(mockSavePassword).not.toHaveBeenCalled();
    });

    it('falha ao gravar avisa que salvou no servidor e encerra a troca', async () => {
      mockSavePassword.mockRejectedValue(new Error('storage'));

      await submitNewPassword();

      await waitFor(() => expect(mockFinishPassword).toHaveBeenCalledTimes(1));
      expect(Alert.alert).toHaveBeenCalledWith(
        'Dados salvos no servidor',
        expect.any(String),
      );
    });

    it('troca só de nome/e-mail não inicia troca de senha', async () => {
      const user = userEvent.setup();
      await renderProfile();

      await user.press(
        screen.getByRole('button', { name: 'Confirmar mudanças' }),
      );

      await waitFor(() => expect(mockUpdateUser).toHaveBeenCalled());
      expect(mockStartPasswordChange).not.toHaveBeenCalled();
    });
  });

  it('envia PUT sem campos de senha', async () => {
    const user = userEvent.setup();
    await renderProfile();

    await user.press(
      screen.getByRole('button', { name: 'Confirmar mudanças' }),
    );

    await waitFor(() =>
      expect(put).toHaveBeenCalledWith('/profile', {
        name: 'João',
        email: 'joao@gobarber.com',
      }),
    );
    expect(mockUpdateUser).toHaveBeenCalledWith(savedUser);
    expect(Alert.alert).toHaveBeenCalledWith('Perfil atualizado com sucesso!');
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('envia PUT com troca de senha', async () => {
    const user = userEvent.setup();
    await renderProfile();

    await user.type(screen.getByPlaceholderText('Senha atual'), '123456');
    await user.type(screen.getByPlaceholderText('Nova senha'), 'abcdef');
    await user.type(screen.getByPlaceholderText('Confirmar senha'), 'abcdef');
    await user.press(
      screen.getByRole('button', { name: 'Confirmar mudanças' }),
    );

    await waitFor(() =>
      expect(put).toHaveBeenCalledWith('/profile', {
        name: 'João',
        email: 'joao@gobarber.com',
        oldPassword: '123456',
        password: 'abcdef',
        passwordConfirmation: 'abcdef',
      }),
    );
  });

  it('regras de senha não chamam a API', async () => {
    const user = userEvent.setup();
    await renderProfile();

    await user.type(screen.getByPlaceholderText('Nova senha'), '123');
    await user.press(
      screen.getByRole('button', { name: 'Confirmar mudanças' }),
    );

    expect(screen.getByText('Senha atual obrigatória')).toBeOnTheScreen();
    expect(screen.getByText('No mínimo 6 dígitos')).toBeOnTheScreen();
    expect(screen.getByText('Campo obrigatório')).toBeOnTheScreen();

    await user.type(screen.getByPlaceholderText('Senha atual'), '123456');
    await user.type(screen.getByPlaceholderText('Nova senha'), '456');
    await user.type(screen.getByPlaceholderText('Confirmar senha'), 'outra');
    await user.press(
      screen.getByRole('button', { name: 'Confirmar mudanças' }),
    );

    expect(screen.getByText('A senha informada é diferente')).toBeOnTheScreen();
    expect(put).not.toHaveBeenCalled();
  });

  it('mapeia erro 400 e mantém o formulário', async () => {
    put.mockRejectedValue(axiosError(400, 'Email already in use'));
    const user = userEvent.setup();
    await renderProfile();

    await user.clear(screen.getByPlaceholderText('E-mail'));
    await user.type(
      screen.getByPlaceholderText('E-mail'),
      'outro@gobarber.com',
    );
    await user.type(screen.getByPlaceholderText('Senha atual'), '123456');
    await user.press(
      screen.getByRole('button', { name: 'Confirmar mudanças' }),
    );

    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith(
        'Erro na atualização',
        'Este e-mail já está em uso.',
      ),
    );
    expect(screen.getByPlaceholderText('E-mail').props.value).toBe(
      'outro@gobarber.com',
    );
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('mapeia senha atual incorreta', async () => {
    put.mockRejectedValue(axiosError(400, 'Old password does not match'));
    const user = userEvent.setup();
    await renderProfile();

    await user.type(screen.getByPlaceholderText('Senha atual'), '123456');
    await user.type(screen.getByPlaceholderText('Nova senha'), 'abcdef');
    await user.type(screen.getByPlaceholderText('Confirmar senha'), 'abcdef');
    await user.press(
      screen.getByRole('button', { name: 'Confirmar mudanças' }),
    );

    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith(
        'Erro na atualização',
        'A senha atual está incorreta.',
      ),
    );
  });

  it.each([
    [60, 'Tente novamente em 1 minuto.'],
    [900, 'Tente novamente em 15 minutos.'],
    [undefined, 'Tente novamente mais tarde.'],
  ])('429 com retryAfter %p avisa e mantém o formulário', async (retryAfter, message) => {
    put.mockRejectedValue(
      Object.assign(new Error('fail'), {
        isAxiosError: true,
        response: { status: 429, data: { retryAfter } },
      }),
    );
    const user = userEvent.setup();
    await renderProfile();

    await user.type(screen.getByPlaceholderText('Senha atual'), '123456');
    await user.type(screen.getByPlaceholderText('Nova senha'), 'abcdef');
    await user.type(screen.getByPlaceholderText('Confirmar senha'), 'abcdef');
    await user.press(
      screen.getByRole('button', { name: 'Confirmar mudanças' }),
    );

    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith('Muitas tentativas', message),
    );
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(screen.getByPlaceholderText('Senha atual').props.value).toBe(
      '123456',
    );
    expect(screen.getByPlaceholderText('Nova senha').props.value).toBe('abcdef');
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(mockUpdateUser).not.toHaveBeenCalled();
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  describe('troca de e-mail', () => {
    const SAVE = { name: 'Confirmar mudanças' };

    async function changeEmail(value: string) {
      const user = userEvent.setup();

      await user.clear(screen.getByPlaceholderText('E-mail'));
      await user.type(screen.getByPlaceholderText('E-mail'), value);

      return user;
    }

    it('e-mail mudado sem senha atual não chama a API', async () => {
      await renderProfile();
      const user = await changeEmail('novo@gobarber.com');

      await user.press(screen.getByRole('button', SAVE));

      expect(
        screen.getByText('Informe a senha atual para trocar o e-mail'),
      ).toBeOnTheScreen();
      expect(put).not.toHaveBeenCalled();
    });

    it('e-mail mudado só com a senha atual envia sem password', async () => {
      await renderProfile();
      const user = await changeEmail('novo@gobarber.com');

      await user.type(screen.getByPlaceholderText('Senha atual'), '123456');
      await user.press(screen.getByRole('button', SAVE));

      await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
      expect(put.mock.calls[0]).toEqual([
        '/profile',
        {
          name: 'João',
          email: 'novo@gobarber.com',
          oldPassword: '123456',
        },
      ]);
    });

    it('e-mail mudado com nova senha envia tudo', async () => {
      await renderProfile();
      const user = await changeEmail('novo@gobarber.com');

      await user.type(screen.getByPlaceholderText('Senha atual'), '123456');
      await user.type(screen.getByPlaceholderText('Nova senha'), 'abcdef');
      await user.type(screen.getByPlaceholderText('Confirmar senha'), 'abcdef');
      await user.press(screen.getByRole('button', SAVE));

      await waitFor(() =>
        expect(put).toHaveBeenCalledWith('/profile', {
          name: 'João',
          email: 'novo@gobarber.com',
          oldPassword: '123456',
          password: 'abcdef',
          passwordConfirmation: 'abcdef',
        }),
      );
    });

    it('e-mail mudado com nova senha inválida não chama a API', async () => {
      await renderProfile();
      const user = await changeEmail('novo@gobarber.com');

      await user.type(screen.getByPlaceholderText('Senha atual'), '123456');
      await user.type(screen.getByPlaceholderText('Nova senha'), 'abc');
      await user.type(screen.getByPlaceholderText('Confirmar senha'), 'abd');
      await user.press(screen.getByRole('button', SAVE));

      expect(screen.getByText('No mínimo 6 dígitos')).toBeOnTheScreen();
      expect(
        screen.getByText('A senha informada é diferente'),
      ).toBeOnTheScreen();
      expect(put).not.toHaveBeenCalled();
    });

    it('e-mail mudado com confirmação sem nova senha exige a nova senha', async () => {
      await renderProfile();
      const user = await changeEmail('novo@gobarber.com');

      await user.type(screen.getByPlaceholderText('Senha atual'), '123456');
      await user.type(screen.getByPlaceholderText('Confirmar senha'), 'abcdef');
      await user.press(screen.getByRole('button', SAVE));

      expect(screen.getByText('Campo obrigatório')).toBeOnTheScreen();
      expect(put).not.toHaveBeenCalled();
    });

    it('e-mail igual com espaços ao redor não exige senha atual', async () => {
      await renderProfile();
      const user = await changeEmail('  joao@gobarber.com  ');

      await user.press(screen.getByRole('button', SAVE));

      await waitFor(() =>
        expect(put).toHaveBeenCalledWith('/profile', {
          name: 'João',
          email: 'joao@gobarber.com',
        }),
      );
    });

    it('e-mail novo com espaços ao redor é enviado sem espaços', async () => {
      await renderProfile();
      const user = await changeEmail('  novo@gobarber.com  ');

      await user.type(screen.getByPlaceholderText('Senha atual'), '123456');
      await user.press(screen.getByRole('button', SAVE));

      await waitFor(() =>
        expect(put).toHaveBeenCalledWith('/profile', {
          name: 'João',
          email: 'novo@gobarber.com',
          oldPassword: '123456',
        }),
      );
    });

    it('e-mail igual com só a senha atual preenchida continua inválido', async () => {
      await renderProfile();
      const user = userEvent.setup();

      await user.type(screen.getByPlaceholderText('Senha atual'), '123456');
      await user.press(screen.getByRole('button', SAVE));

      expect(screen.getAllByText('Campo obrigatório').length).toBeGreaterThan(
        0,
      );
      expect(put).not.toHaveBeenCalled();
    });

    it('mapeia o erro de senha atual ausente vindo da API', async () => {
      put.mockRejectedValue(
        axiosError(
          400,
          'You need to inform the old password to change the email',
        ),
      );
      await renderProfile();
      const user = await changeEmail('novo@gobarber.com');

      await user.type(screen.getByPlaceholderText('Senha atual'), '123456');
      await user.press(screen.getByRole('button', SAVE));

      await waitFor(() =>
        expect(Alert.alert).toHaveBeenCalledWith(
          'Erro na atualização',
          'Informe a senha atual para trocar o e-mail.',
        ),
      );
    });
  });

  describe('e-mail desatualizado no aparelho', () => {
    const SAVE = { name: 'Confirmar mudanças' };
    const remote = { id: '1', name: 'João', email: 'b@gobarber.com' };

    function deferredGet() {
      let resolve: (v: unknown) => void = () => undefined;
      get.mockReturnValue(new Promise(r => (resolve = r)));

      return (data: unknown = remote) => act(async () => resolve({ data }));
    }

    beforeEach(() => {
      mockAuth.user = { ...initialUser, avatar_url: 'foto.jpg' };
      mockUpdateUser.mockImplementation(async (next: typeof initialUser) =>
        setSessionUser(next),
      );
    });

    it('mostra o e-mail do servidor, salva só o nome sem senha e preserva o avatar', async () => {
      get.mockResolvedValue({ data: remote });
      const user = userEvent.setup();
      await renderProfile();

      await waitFor(() =>
        expect(screen.getByPlaceholderText('E-mail').props.value).toBe(
          'b@gobarber.com',
        ),
      );
      expect(mockUpdateUser).toHaveBeenCalledWith({
        id: '1',
        name: 'João',
        email: 'b@gobarber.com',
        avatar_url: 'foto.jpg',
      });

      await user.clear(screen.getByPlaceholderText('Nome'));
      await user.type(screen.getByPlaceholderText('Nome'), 'Maria');
      await user.press(screen.getByRole('button', SAVE));

      await waitFor(() =>
        expect(put).toHaveBeenCalledWith('/profile', {
          name: 'Maria',
          email: 'b@gobarber.com',
        }),
      );
    });

    it('não sobrescreve o e-mail já digitado e passa a comparar com o do servidor', async () => {
      const respond = deferredGet();
      const user = userEvent.setup();
      await renderProfile();

      await user.clear(screen.getByPlaceholderText('E-mail'));
      await user.type(screen.getByPlaceholderText('E-mail'), 'b@gobarber.com');
      await respond();

      expect(screen.getByPlaceholderText('E-mail').props.value).toBe(
        'b@gobarber.com',
      );
      await user.press(screen.getByRole('button', SAVE));

      await waitFor(() =>
        expect(put).toHaveBeenCalledWith('/profile', {
          name: 'João',
          email: 'b@gobarber.com',
        }),
      );
    });

    it('e-mail digitado diferente do servidor continua exigindo a senha atual', async () => {
      const respond = deferredGet();
      const user = userEvent.setup();
      await renderProfile();

      await user.clear(screen.getByPlaceholderText('E-mail'));
      await user.type(screen.getByPlaceholderText('E-mail'), 'c@gobarber.com');
      await respond();
      await user.press(screen.getByRole('button', SAVE));

      expect(screen.getByPlaceholderText('E-mail').props.value).toBe(
        'c@gobarber.com',
      );
      expect(
        screen.getByText('Informe a senha atual para trocar o e-mail'),
      ).toBeOnTheScreen();
      expect(put).not.toHaveBeenCalled();
    });

    it.each([
      ['rede', () => Promise.reject(new Error('rede'))],
      ['401', () => Promise.reject(axiosError(401))],
      [
        'gravação no aparelho',
        () => {
          // O estado em memória muda; só a gravação no aparelho falha.
          mockUpdateUser.mockImplementation(
            async (next: typeof initialUser) => {
              setSessionUser(next);
              throw new Error('storage');
            },
          );

          return Promise.resolve({ data: remote });
        },
      ],
    ])(
      'falha do GET (%s) é silenciosa e a tela segue funcional',
      async (_n, make) => {
        get.mockImplementation(make);
        const user = userEvent.setup();
        await renderProfile();

        await waitFor(() => expect(get).toHaveBeenCalledWith('/profile'));
        await act(async () => undefined);

        expect(Alert.alert).not.toHaveBeenCalled();
        await user.press(screen.getByRole('button', SAVE));
        await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
      },
    );

    it('resposta do GET depois de iniciar o PUT é ignorada', async () => {
      const respond = deferredGet();
      let finish: (v: unknown) => void = () => undefined;
      put.mockReturnValue(new Promise(r => (finish = r)));
      const user = userEvent.setup();
      await renderProfile();

      await user.press(screen.getByRole('button', SAVE));
      await respond();

      expect(screen.getByPlaceholderText('E-mail').props.value).toBe(
        'joao@gobarber.com',
      );
      expect(mockUpdateUser).not.toHaveBeenCalled();

      await act(async () => finish({ data: savedUser }));
    });

    it('resposta do GET depois de desmontar é ignorada', async () => {
      const respond = deferredGet();
      await renderProfile();

      await screen.unmount();
      await respond();

      expect(mockUpdateUser).not.toHaveBeenCalled();
    });

    it('resposta inválida ou de outro usuário é ignorada', async () => {
      get.mockResolvedValue({ data: { ...remote, id: '2' } });
      await renderProfile();
      await act(async () => undefined);

      expect(screen.getByPlaceholderText('E-mail').props.value).toBe(
        'joao@gobarber.com',
      );

      await screen.unmount();
      get.mockResolvedValue({ data: [] });
      await renderProfile();
      await act(async () => undefined);

      expect(mockUpdateUser).not.toHaveBeenCalled();
    });
  });

  it('401 não mostra aviso', async () => {
    put.mockRejectedValue(axiosError(401));
    const user = userEvent.setup();
    await renderProfile();

    await user.press(
      screen.getByRole('button', { name: 'Confirmar mudanças' }),
    );

    await waitFor(() => expect(put).toHaveBeenCalled());
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('toque duplo envia um único PUT', async () => {
    let resolve: (v: unknown) => void = () => undefined;
    put.mockReturnValue(new Promise(r => (resolve = r)));
    const user = userEvent.setup();
    await renderProfile();

    const button = screen.getByRole('button', { name: 'Confirmar mudanças' });
    await user.press(button);
    await user.press(button);
    resolve({ data: savedUser });

    await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
    expect(put).toHaveBeenCalledTimes(1);
  });

  it('falha ao gravar no aparelho não diz que a atualização falhou', async () => {
    mockUpdateUser.mockRejectedValue(new Error('storage'));
    const user = userEvent.setup();
    await renderProfile();

    await user.press(
      screen.getByRole('button', { name: 'Confirmar mudanças' }),
    );

    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith(
        'Dados salvos no servidor',
        expect.any(String),
      ),
    );
    expect(Alert.alert).not.toHaveBeenCalledWith(
      'Perfil atualizado com sucesso!',
    );
  });

  it('cancelar a foto não chama a API', async () => {
    picker.launchImageLibraryAsync.mockResolvedValue({
      canceled: true,
      assets: null,
    });
    await renderProfile();

    await chooseSource('Galeria');

    await waitFor(() =>
      expect(picker.launchImageLibraryAsync).toHaveBeenCalled(),
    );
    expect(patch).not.toHaveBeenCalled();
  });

  it('foto válida envia o campo avatar e preserva o texto digitado', async () => {
    const append = jest.spyOn(FormData.prototype, 'append');
    picker.launchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [validAsset],
    });
    const user = userEvent.setup();
    await renderProfile();

    await user.clear(screen.getByPlaceholderText('Nome'));
    await user.type(screen.getByPlaceholderText('Nome'), 'Maria');
    await chooseSource('Galeria');

    await waitFor(() => expect(patch).toHaveBeenCalledTimes(1));
    const [url] = patch.mock.calls[0];
    expect(url).toBe('/users/avatar');
    expect(append).toHaveBeenCalledWith('avatar', {
      uri: 'file:///foto.jpg',
      type: 'image/jpeg',
      name: 'avatar.jpg',
    });
    expect(picker.launchImageLibraryAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
      }),
    );
    await waitFor(() => expect(mockUpdateUser).toHaveBeenCalledWith(savedUser));
    expect(screen.getByPlaceholderText('Nome').props.value).toBe('Maria');
  });

  it('foto acima de 2 MB não é enviada', async () => {
    picker.launchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [{ ...validAsset, fileSize: 3 * 1024 * 1024 }],
    });
    await renderProfile();

    await chooseSource('Galeria');

    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith(
        'Imagem muito grande',
        'A imagem deve ter no máximo 2 MB.',
      ),
    );
    expect(patch).not.toHaveBeenCalled();
  });

  it('permissão da câmera negada mostra aviso e não abre a câmera', async () => {
    picker.requestCameraPermissionsAsync.mockResolvedValue({
      granted: false,
    } as never);
    await renderProfile();

    await chooseSource('Câmera');

    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith(
        'Permissão negada',
        expect.any(String),
      ),
    );
    expect(picker.launchCameraAsync).not.toHaveBeenCalled();
    expect(patch).not.toHaveBeenCalled();
  });

  async function submitWithName(name: string) {
    const user = userEvent.setup();
    await renderProfile();

    await fireEvent.changeText(screen.getByPlaceholderText('Nome'), name);
    await user.press(
      screen.getByRole('button', { name: 'Confirmar mudanças' }),
    );
  }

  it('nome com 100 caracteres é enviado', async () => {
    await submitWithName('a'.repeat(100));

    expect(put).toHaveBeenCalledWith('/profile', {
      name: 'a'.repeat(100),
      email: 'joao@gobarber.com',
    });
  });

  it('nome com 101 caracteres mostra a mensagem e não envia', async () => {
    await submitWithName('a'.repeat(101));

    expect(screen.getByText('No máximo 100 caracteres')).toBeOnTheScreen();
    expect(put).not.toHaveBeenCalled();
  });

  it('só sai depois de confirmar', async () => {
    const user = userEvent.setup();
    await renderProfile();

    await user.press(screen.getByRole('button', { name: 'Sair' }));
    expect(mockSignOut).not.toHaveBeenCalled();

    await act(async () => {
      await lastAlertButtons()
        .find(b => b.text === 'Sair')
        ?.onPress?.();
    });
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it('abre a Política de Privacidade sem perder o que foi digitado', async () => {
    const openURL = jest
      .spyOn(Linking, 'openURL')
      .mockResolvedValue(undefined);
    const original = process.env.EXPO_PUBLIC_WEB_URL;
    process.env.EXPO_PUBLIC_WEB_URL = 'https://web.exemplo.com';
    const user = userEvent.setup();
    await renderProfile();

    await user.type(screen.getByPlaceholderText('Nova senha'), 'segredo123');
    await user.press(
      screen.getByRole('link', { name: 'Política de Privacidade' }),
    );

    expect(openURL).toHaveBeenCalledWith(
      'https://web.exemplo.com/privacidade',
    );
    expect(screen.getByPlaceholderText('Nova senha')).toHaveDisplayValue(
      'segredo123',
    );
    expect(navigation.navigate).not.toHaveBeenCalled();

    openURL.mockRestore();
    if (original === undefined) {
      delete process.env.EXPO_PUBLIC_WEB_URL;
    } else {
      process.env.EXPO_PUBLIC_WEB_URL = original;
    }
  });
});
