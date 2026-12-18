import React from 'react';
import { Alert, type AlertButton } from 'react-native';
import {
  act,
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

jest.mock('../../../hooks/auth', () => ({
  useAuth: () => ({
    user: {
      id: '1',
      name: 'João',
      email: 'joao@gobarber.com',
      avatar_url: null,
    },
    updateUser: mockUpdateUser,
    signOut: mockSignOut,
  }),
}));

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

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    put = jest.spyOn(api, 'put').mockResolvedValue({ data: savedUser });
    patch = jest.spyOn(api, 'patch').mockResolvedValue({ data: savedUser });
    mockUpdateUser.mockResolvedValue(undefined);
    mockSignOut.mockResolvedValue(undefined);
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
});
