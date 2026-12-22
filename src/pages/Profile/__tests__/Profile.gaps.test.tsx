import React from 'react';
import { Alert, type AlertButton } from 'react-native';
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

import api from '../../../services/api';
import type { AppScreenProps } from '../../../routes/types';
import Profile from '..';

// Guarda o onPress real de cada Button, para acionar o mesmo handler duas
// vezes antes de qualquer re-render (o RNTL só alcança o Pressable por eventos).
interface ButtonMockProps {
  children: string;
  onPress: () => unknown;
  disabled?: boolean;
  [key: string]: unknown;
}

const mockPressHandlers: Record<string, () => unknown> = {};
const SAVE_LABEL = 'Confirmar mudanças';

jest.mock('../../../components/Button', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  const { createElement } = jest.requireActual('react');

  return {
    __esModule: true,
    default: ({
      children,
      onPress,
      disabled,
      ...rest
    }: ButtonMockProps) => {
      mockPressHandlers[children] = onPress;

      return createElement(
        Pressable,
        { accessibilityRole: 'button', onPress, disabled, ...rest },
        createElement(Text, null, children),
      );
    },
  };
});

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

const mockUpdateUser = jest.fn();
const mockSignOut = jest.fn();
const mockSession: { user: object | undefined } = { user: undefined };

jest.mock('../../../hooks/auth', () => ({
  useAuth: () => ({
    user: mockSession.user,
    updateUser: mockUpdateUser,
    signOut: mockSignOut,
    startPasswordChange: () => ({
      save: mockUpdateUser,
      finish: jest.fn(),
    }),
  }),
}));

const loggedUser = {
  id: '1',
  name: 'João',
  email: 'joao@gobarber.com',
  avatar_url: null,
};
const picker = jest.mocked(ImagePicker);
const navigation = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  isFocused: jest.fn(() => true),
};
const savedUser = {
  id: '1',
  name: 'João',
  email: 'joao@gobarber.com',
  avatar_url: 'a.jpg',
};

function axiosError(status?: number, message?: string) {
  return Object.assign(new Error('fail'), {
    isAxiosError: true,
    response: status ? { status, data: { message } } : undefined,
  });
}

function deferred<T = unknown>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

const profileTree = () => {
  const props = {
    navigation,
    route: { key: 'Profile', name: 'Profile' },
  } as unknown as AppScreenProps<'Profile'>;

  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 640 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <Profile {...props} />
    </SafeAreaProvider>
  );
};

async function renderProfile() {
  await render(profileTree());
}

function lastAlertButtons(): AlertButton[] {
  const calls = jest.mocked(Alert.alert).mock.calls;

  return calls[calls.length - 1][2] ?? [];
}

async function openSourceMenu() {
  const user = userEvent.setup();

  await user.press(
    screen.getByRole('button', { name: 'Trocar foto de perfil' }),
  );
}

async function chooseSource(label: 'Câmera' | 'Galeria') {
  await openSourceMenu();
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

const saveButton = () =>
  screen.getByRole('button', { name: 'Confirmar mudanças' });

describe('Profile - lacunas e tentativas de quebrar', () => {
  let put: jest.SpyInstance;
  let patch: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    navigation.isFocused.mockReturnValue(true);
    mockSession.user = loggedUser;
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    jest.spyOn(api, 'get').mockResolvedValue({ data: loggedUser });
    put = jest.spyOn(api, 'put').mockResolvedValue({ data: savedUser });
    patch = jest.spyOn(api, 'patch').mockResolvedValue({ data: savedUser });
    mockUpdateUser.mockResolvedValue(undefined);
    mockSignOut.mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('a) foco ao terminar o PUT', () => {
    it('não chama goBack se a tela perdeu o foco durante o PUT, mas grava o usuário', async () => {
      const request = deferred<{ data: typeof savedUser }>();
      put.mockReturnValue(request.promise);
      const user = userEvent.setup();
      await renderProfile();

      await user.press(saveButton());
      expect(put).toHaveBeenCalledTimes(1);

      // A pessoa abriu outra tela enquanto o PUT estava em andamento.
      navigation.isFocused.mockReturnValue(false);
      await act(async () => request.resolve({ data: savedUser }));

      await waitFor(() =>
        expect(mockUpdateUser).toHaveBeenCalledWith(savedUser),
      );
      expect(navigation.isFocused).toHaveBeenCalled();
      expect(navigation.goBack).not.toHaveBeenCalled();
    });

    it('chama goBack quando a tela segue em foco', async () => {
      const user = userEvent.setup();
      await renderProfile();

      await user.press(saveButton());

      await waitFor(() => expect(navigation.goBack).toHaveBeenCalledTimes(1));
    });
  });

  describe('b) trava síncrona por ref', () => {
    it('dois acionamentos no mesmo tick geram um único PUT', async () => {
      const request = deferred<{ data: typeof savedUser }>();
      put.mockReturnValue(request.promise);
      await renderProfile();

      const onPress = mockPressHandlers[SAVE_LABEL];

      // Sem await entre as chamadas: o segundo toque chega antes do re-render.
      await act(async () => {
        void onPress();
        void onPress();
      });

      expect(put).toHaveBeenCalledTimes(1);

      await act(async () => request.resolve({ data: savedUser }));
      await waitFor(() => expect(navigation.goBack).toHaveBeenCalledTimes(1));
      expect(put).toHaveBeenCalledTimes(1);
    });

    it('libera a trava depois de um erro e permite nova tentativa', async () => {
      put.mockRejectedValueOnce(axiosError(500));
      const user = userEvent.setup();
      await renderProfile();

      await user.press(saveButton());
      await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
      await user.press(saveButton());

      await waitFor(() => expect(put).toHaveBeenCalledTimes(2));
    });

    it('salvar durante o envio da foto não dispara PUT', async () => {
      const upload = deferred<{ data: typeof savedUser }>();
      patch.mockReturnValue(upload.promise);
      picker.launchImageLibraryAsync.mockResolvedValue({
        canceled: false,
        assets: [validAsset],
      });
      const user = userEvent.setup();
      await renderProfile();

      await chooseSource('Galeria');
      await waitFor(() => expect(patch).toHaveBeenCalledTimes(1));

      await fireEvent.press(saveButton());
      await user.press(saveButton());

      expect(put).not.toHaveBeenCalled();

      await act(async () => upload.resolve({ data: savedUser }));
    });

    it('trocar a foto durante o PUT não abre o seletor', async () => {
      const request = deferred<{ data: typeof savedUser }>();
      put.mockReturnValue(request.promise);
      const user = userEvent.setup();
      await renderProfile();

      await user.press(saveButton());
      const callsBefore = jest.mocked(Alert.alert).mock.calls.length;
      await user.press(
        screen.getByRole('button', { name: 'Trocar foto de perfil' }),
      );

      expect(jest.mocked(Alert.alert).mock.calls.length).toBe(callsBefore);

      await act(async () => request.resolve({ data: savedUser }));
    });

    it('duas escolhas de origem no mesmo tick abrem o seletor uma vez', async () => {
      const pick = deferred<ImagePicker.ImagePickerResult>();
      picker.launchImageLibraryAsync.mockReturnValue(pick.promise);
      await renderProfile();
      await openSourceMenu();
      const library = lastAlertButtons().find(b => b.text === 'Galeria');

      await act(async () => {
        void library?.onPress?.();
        void library?.onPress?.();
      });

      expect(picker.launchImageLibraryAsync).toHaveBeenCalledTimes(1);

      await act(async () => pick.resolve({ canceled: true, assets: null }));
    });
  });

  describe('5) validação de senha sem PUT', () => {
    const cases: [string, [string, string, string], string][] = [
      ['nova senha sem a atual', ['', 'abcdef', 'abcdef'], 'Senha atual obrigatória'],
      ['só a confirmação preenchida', ['', '', 'abcdef'], 'Senha atual obrigatória'],
      ['só a senha atual preenchida', ['123456', '', ''], 'Campo obrigatório'],
      ['nova senha com 5 caracteres', ['123456', 'abcde', 'abcde'], 'No mínimo 6 dígitos'],
      ['confirmação diferente', ['123456', 'abcdef', 'abcdeg'], 'A senha informada é diferente'],
      ['confirmação vazia', ['123456', 'abcdef', ''], 'Campo obrigatório'],
    ];

    it.each(cases)('%s: nenhum PUT', async (_name, [old, next, conf], text) => {
      const user = userEvent.setup();
      await renderProfile();

      if (old) {
        await user.type(screen.getByPlaceholderText('Senha atual'), old);
      }
      if (next) {
        await user.type(screen.getByPlaceholderText('Nova senha'), next);
      }
      if (conf) {
        await user.type(screen.getByPlaceholderText('Confirmar senha'), conf);
      }
      await user.press(saveButton());

      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
      expect(put).not.toHaveBeenCalled();
      expect(navigation.goBack).not.toHaveBeenCalled();
    });

    it('nova senha com exatamente 6 caracteres é aceita', async () => {
      const user = userEvent.setup();
      await renderProfile();

      await user.type(screen.getByPlaceholderText('Senha atual'), '1');
      await user.type(screen.getByPlaceholderText('Nova senha'), 'abcdef');
      await user.type(screen.getByPlaceholderText('Confirmar senha'), 'abcdef');
      await user.press(saveButton());

      await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
    });

    it('nome vazio e e-mail inválido bloqueiam o PUT', async () => {
      const user = userEvent.setup();
      await renderProfile();

      await user.clear(screen.getByPlaceholderText('Nome'));
      await user.clear(screen.getByPlaceholderText('E-mail'));
      await user.type(screen.getByPlaceholderText('E-mail'), 'sem-arroba');
      await user.press(saveButton());

      expect(screen.getByText('Nome obrigatório')).toBeOnTheScreen();
      expect(screen.getByText('Digite um e-mail válido')).toBeOnTheScreen();
      expect(put).not.toHaveBeenCalled();
    });

    it('apenas espaços no nome bloqueiam o PUT', async () => {
      const user = userEvent.setup();
      await renderProfile();

      await user.clear(screen.getByPlaceholderText('Nome'));
      await user.type(screen.getByPlaceholderText('Nome'), '   ');
      await user.press(saveButton());

      expect(screen.getByText('Nome obrigatório')).toBeOnTheScreen();
      expect(put).not.toHaveBeenCalled();
    });

    it('senha preenchida e depois apagada volta a enviar sem campos de senha', async () => {
      const user = userEvent.setup();
      await renderProfile();

      await user.type(screen.getByPlaceholderText('Senha atual'), '123456');
      await user.clear(screen.getByPlaceholderText('Senha atual'));
      await user.press(saveButton());

      await waitFor(() =>
        expect(put).toHaveBeenCalledWith('/profile', {
          name: 'João',
          email: 'joao@gobarber.com',
        }),
      );
    });
  });

  describe('7) erros do PUT', () => {
    it.each([
      [500, undefined],
      [400, 'Qualquer outra coisa'],
      [400, undefined],
      [undefined, undefined],
    ])('status %p / "%s": aviso genérico em português e formulário mantido', async (status, message) => {
      put.mockRejectedValue(axiosError(status, message));
      const user = userEvent.setup();
      await renderProfile();

      await user.clear(screen.getByPlaceholderText('Nome'));
      await user.type(screen.getByPlaceholderText('Nome'), 'Novo Nome');
      await user.press(saveButton());

      await waitFor(() =>
        expect(Alert.alert).toHaveBeenCalledWith(
          'Erro na atualização',
          'Ocorreu um erro ao atualizar o perfil, tente novamente.',
        ),
      );
      expect(screen.getByPlaceholderText('Nome').props.value).toBe(
        'Novo Nome',
      );
      expect(mockUpdateUser).not.toHaveBeenCalled();
      expect(navigation.goBack).not.toHaveBeenCalled();
      expect(
        screen.getByRole('button', { name: 'Confirmar mudanças' }),
      ).toBeEnabled();
    });
  });

  describe('9) foto: casos de erro', () => {
    it('413 mostra o limite de 2 MB', async () => {
      patch.mockRejectedValue(axiosError(413));
      picker.launchImageLibraryAsync.mockResolvedValue({
        canceled: false,
        assets: [validAsset],
      });
      await renderProfile();

      await chooseSource('Galeria');

      await waitFor(() =>
        expect(Alert.alert).toHaveBeenCalledWith(
          'Erro no envio',
          'A imagem deve ter no máximo 2 MB.',
        ),
      );
      expect(mockUpdateUser).not.toHaveBeenCalled();
    });

    it.each([400, 500, undefined])(
      'status %p no PATCH mostra aviso genérico em português',
      async status => {
        patch.mockRejectedValue(axiosError(status, 'Invalid file'));
        picker.launchImageLibraryAsync.mockResolvedValue({
          canceled: false,
          assets: [validAsset],
        });
        await renderProfile();

        await chooseSource('Galeria');

        await waitFor(() =>
          expect(Alert.alert).toHaveBeenCalledWith(
            'Erro no envio',
            'Ocorreu um erro ao atualizar a foto, tente novamente.',
          ),
        );
        expect(mockUpdateUser).not.toHaveBeenCalled();
      },
    );

    it('401 no PATCH não mostra aviso próprio', async () => {
      patch.mockRejectedValue(axiosError(401));
      picker.launchImageLibraryAsync.mockResolvedValue({
        canceled: false,
        assets: [validAsset],
      });
      await renderProfile();
      const before = jest.mocked(Alert.alert).mock.calls.length;

      await chooseSource('Galeria');

      await waitFor(() => expect(patch).toHaveBeenCalled());
      expect(jest.mocked(Alert.alert).mock.calls.length).toBe(before + 1); // só o menu
    });

    it('libera os botões depois de falhar e permite nova tentativa', async () => {
      patch.mockRejectedValueOnce(axiosError(500));
      picker.launchImageLibraryAsync.mockResolvedValue({
        canceled: false,
        assets: [validAsset],
      });
      await renderProfile();

      await chooseSource('Galeria');
      await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith(
        'Erro no envio',
        expect.any(String),
      ));
      await waitFor(() =>
        expect(
          screen.getByRole('button', { name: 'Trocar foto de perfil' }),
        ).toBeEnabled(),
      );
      await chooseSource('Galeria');

      await waitFor(() => expect(patch).toHaveBeenCalledTimes(2));
    });

    it.each([
      ['image/gif', 'file:///a.gif'],
      ['application/pdf', 'file:///a.pdf'],
      ['text/plain', 'file:///a.txt'],
    ])('tipo %s é recusado sem chamar a API', async (mimeType, uri) => {
      picker.launchImageLibraryAsync.mockResolvedValue({
        canceled: false,
        assets: [{ ...validAsset, mimeType, uri }],
      });
      await renderProfile();

      await chooseSource('Galeria');

      await waitFor(() =>
        expect(Alert.alert).toHaveBeenCalledWith(
          'Imagem inválida',
          'Use uma imagem JPEG, PNG ou WebP.',
        ),
      );
      expect(patch).not.toHaveBeenCalled();
    });

    it('sem mimeType usa a extensão (png) e envia', async () => {
      const append = jest.spyOn(FormData.prototype, 'append');
      picker.launchImageLibraryAsync.mockResolvedValue({
        canceled: false,
        assets: [
          {
            uri: 'file:///foto.PNG?x=1',
            width: 1,
            height: 1,
            fileSize: 10,
          },
        ],
      });
      await renderProfile();

      await chooseSource('Galeria');

      await waitFor(() => expect(patch).toHaveBeenCalledTimes(1));
      expect(append).toHaveBeenCalledWith('avatar', {
        uri: 'file:///foto.PNG?x=1',
        type: 'image/png',
        name: 'avatar.png',
      });
    });

    it('limite: exatamente 2 MB é enviado e 2 MB + 1 byte é recusado', async () => {
      picker.launchImageLibraryAsync.mockResolvedValue({
        canceled: false,
        assets: [{ ...validAsset, fileSize: 2 * 1024 * 1024 }],
      });
      await renderProfile();

      await chooseSource('Galeria');
      await waitFor(() => expect(patch).toHaveBeenCalledTimes(1));
      await waitFor(() =>
        expect(
          screen.getByRole('button', { name: 'Trocar foto de perfil' }),
        ).toBeEnabled(),
      );

      picker.launchImageLibraryAsync.mockResolvedValue({
        canceled: false,
        assets: [{ ...validAsset, fileSize: 2 * 1024 * 1024 + 1 }],
      });
      await chooseSource('Galeria');

      await waitFor(() =>
        expect(Alert.alert).toHaveBeenCalledWith(
          'Imagem muito grande',
          expect.any(String),
        ),
      );
      expect(patch).toHaveBeenCalledTimes(1);
    });

    it('câmera com permissão concedida abre a câmera e envia', async () => {
      picker.requestCameraPermissionsAsync.mockResolvedValue({
        granted: true,
      } as never);
      picker.launchCameraAsync.mockResolvedValue({
        canceled: false,
        assets: [validAsset],
      });
      await renderProfile();

      await chooseSource('Câmera');

      await waitFor(() => expect(patch).toHaveBeenCalledTimes(1));
      expect(picker.launchCameraAsync).toHaveBeenCalledTimes(1);
      expect(patch.mock.calls[0][0]).toBe('/users/avatar');
    });

    it('cancelar na câmera não chama a API', async () => {
      picker.requestCameraPermissionsAsync.mockResolvedValue({
        granted: true,
      } as never);
      picker.launchCameraAsync.mockResolvedValue({
        canceled: true,
        assets: null,
      });
      await renderProfile();

      await chooseSource('Câmera');

      await waitFor(() => expect(picker.launchCameraAsync).toHaveBeenCalled());
      expect(patch).not.toHaveBeenCalled();
    });

    it('resultado sem assets é tratado como cancelamento', async () => {
      picker.launchImageLibraryAsync.mockResolvedValue({
        canceled: false,
        assets: [],
      });
      await renderProfile();

      await chooseSource('Galeria');

      await waitFor(() =>
        expect(picker.launchImageLibraryAsync).toHaveBeenCalled(),
      );
      expect(patch).not.toHaveBeenCalled();
      expect(Alert.alert).toHaveBeenCalledTimes(1); // só o menu
    });

    it('falha ao abrir o seletor avisa e libera a tela', async () => {
      picker.launchImageLibraryAsync.mockRejectedValue(new Error('boom'));
      await renderProfile();

      await chooseSource('Galeria');

      await waitFor(() =>
        expect(Alert.alert).toHaveBeenCalledWith(
          'Erro',
          'Não foi possível obter a foto, tente novamente.',
        ),
      );
      expect(
        screen.getByRole('button', { name: 'Trocar foto de perfil' }),
      ).toBeEnabled();
    });

    it('cancelar o menu de origem não aciona o seletor', async () => {
      await renderProfile();
      await openSourceMenu();

      const cancel = lastAlertButtons().find(b => b.text === 'Cancelar');
      expect(cancel).toBeDefined();
      await act(async () => cancel?.onPress?.());

      expect(picker.launchImageLibraryAsync).not.toHaveBeenCalled();
      expect(picker.requestCameraPermissionsAsync).not.toHaveBeenCalled();
      expect(patch).not.toHaveBeenCalled();
    });
  });

  describe('18) sair', () => {
    it('Cancelar no aviso não encerra a sessão', async () => {
      const user = userEvent.setup();
      await renderProfile();

      await user.press(screen.getByRole('button', { name: 'Sair' }));
      const buttons = lastAlertButtons();
      const cancel = buttons.find(b => b.text === 'Cancelar');
      await act(async () => cancel?.onPress?.());

      expect(mockSignOut).not.toHaveBeenCalled();
    });

    it('falha ao encerrar a sessão avisa, sem rejeição não tratada', async () => {
      mockSignOut.mockRejectedValue(new Error('storage'));
      const user = userEvent.setup();
      await renderProfile();

      await user.press(screen.getByRole('button', { name: 'Sair' }));
      await act(async () => {
        await lastAlertButtons()
          .find(b => b.text === 'Sair')
          ?.onPress?.();
      });

      expect(Alert.alert).toHaveBeenLastCalledWith(
        'Erro',
        'Não foi possível encerrar a sessão neste aparelho. Feche o app e saia novamente.',
      );
    });

    it('fica desabilitado enquanto salva e não abre a confirmação', async () => {
      const request = deferred<{ data: typeof savedUser }>();
      put.mockReturnValue(request.promise);
      const user = userEvent.setup();
      await renderProfile();

      await user.press(saveButton());
      const signOutButton = screen.getByRole('button', { name: 'Sair' });

      expect(signOutButton).toBeDisabled();
      expect(signOutButton.props.accessibilityState).toMatchObject({
        disabled: true,
      });
      const alertsBefore = jest.mocked(Alert.alert).mock.calls.length;
      await user.press(signOutButton);
      expect(jest.mocked(Alert.alert).mock.calls.length).toBe(alertsBefore);

      await act(async () => request.resolve({ data: savedUser }));
    });
  });

  describe('sessão encerrada durante o PUT', () => {
    it('não mostra "Perfil atualizado com sucesso!"', async () => {
      const request = deferred<{ data: typeof savedUser }>();
      put.mockReturnValue(request.promise);
      const user = userEvent.setup();
      await renderProfile();

      await user.press(saveButton());
      mockSession.user = undefined;
      await act(async () => screen.rerender(profileTree()));
      await act(async () => request.resolve({ data: savedUser }));

      expect(Alert.alert).not.toHaveBeenCalledWith(
        'Perfil atualizado com sucesso!',
      );
    });
  });

  describe('foto', () => {
    it('o PATCH da foto usa timeout de 60 s', async () => {
      picker.launchImageLibraryAsync.mockResolvedValue({
        canceled: false,
        assets: [validAsset],
      });
      await renderProfile();

      await chooseSource('Galeria');

      await waitFor(() => expect(patch).toHaveBeenCalledTimes(1));
      expect(patch).toHaveBeenCalledWith(
        '/users/avatar',
        expect.anything(),
        { timeout: 60000 },
      );
    });
  });
});
