import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  type TextInputInstance,
  View,
} from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { isAxiosError } from 'axios';
import * as ImagePicker from 'expo-image-picker';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Avatar from '../../components/Avatar';
import Button from '../../components/Button';
import Input from '../../components/Input';
import PrivacyLink from '../../components/PrivacyLink';
import { useAuth, type UpdatedUser, type User } from '../../hooks/auth';
import api, {
  isUnauthorized,
  tooManyAttemptsMessage,
  UPLOAD_TIMEOUT_MS,
} from '../../services/api';
import type { AppScreenProps } from '../../routes/types';
import { createProfileSchema, type ProfileFormData } from './schema';
import {
  Container,
  BackButton,
  AvatarButton,
  AvatarOverlay,
  Title,
  SignOutButton,
  SignOutText,
  DeleteAccountButton,
  DeleteAccountText,
} from './styles';

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const MIME_BY_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

function resolveMimeType(asset: ImagePicker.ImagePickerAsset): string {
  if (asset.mimeType) {
    const mime = asset.mimeType.toLowerCase();

    return mime === 'image/jpg' ? 'image/jpeg' : mime;
  }

  const source = asset.fileName ?? asset.uri;
  const extension = source.split(/[?#]/)[0].split('.').pop()?.toLowerCase();

  return (extension && MIME_BY_EXTENSION[extension]) || 'image/jpeg';
}

function apiMessage(error: unknown): string | undefined {
  return isAxiosError(error) && error.response?.status === 400
    ? (error.response.data as { message?: string } | undefined)?.message
    : undefined;
}

type Busy = 'saving' | 'uploading' | null;

const Profile: React.FC<AppScreenProps<'Profile'>> = ({ navigation }) => {
  const { user, updateUser, startPasswordChange, signOut } = useAuth();
  const { top, bottom } = useSafeAreaInsets();
  // Sessão atual, lida após o await do PUT (a sessão pode ter acabado nele).
  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);
  const emailInputRef = useRef<TextInputInstance>(null);
  const oldPasswordInputRef = useRef<TextInputInstance>(null);
  const passwordInputRef = useRef<TextInputInstance>(null);
  const confirmationInputRef = useRef<TextInputInstance>(null);

  // Trava síncrona: salvar e enviar foto nunca rodam ao mesmo tempo.
  const busyRef = useRef(false);
  const [busy, setBusy] = useState<Busy>(null);

  const currentEmail = user?.email ?? '';
  const schema = useMemo(
    () => createProfileSchema(currentEmail),
    [currentEmail],
  );

  const { control, handleSubmit, getValues, resetField } =
    useForm<ProfileFormData>({
      resolver: zodResolver(schema),
      defaultValues: {
        name: user?.name ?? '',
        email: user?.email ?? '',
        oldPassword: '',
        password: '',
        passwordConfirmation: '',
      },
    });

  const updateUserRef = useRef(updateUser);
  useEffect(() => {
    updateUserRef.current = updateUser;
  }, [updateUser]);
  // Nome e e-mail com que o formulário foi (re)iniciado, para saber o que a
  // pessoa já editou.
  const baselineRef = useRef({
    name: user?.name ?? '',
    email: user?.email ?? '',
  });
  const mountedRef = useRef(true);
  // Depois que um salvamento começa, a resposta do GET não pode sobrescrevê-lo.
  const saveStartedRef = useRef(false);

  // O e-mail guardado no aparelho pode estar desatualizado: confere no servidor.
  useEffect(() => {
    mountedRef.current = true;

    api
      .get<Partial<User>>('/profile')
      .then(async response => {
        const current = userRef.current;
        const { id, name, email } = response.data ?? {};

        if (
          !mountedRef.current ||
          saveStartedRef.current ||
          !current ||
          typeof name !== 'string' ||
          typeof email !== 'string' ||
          !name.trim() ||
          !email.trim() ||
          (id !== undefined && id !== current.id)
        ) {
          return;
        }

        const baseline = baselineRef.current;

        if (getValues('name') === baseline.name && name !== baseline.name) {
          resetField('name', { defaultValue: name });
          baseline.name = name;
        }
        if (getValues('email') === baseline.email && email !== baseline.email) {
          resetField('email', { defaultValue: email });
          baseline.email = email;
        }

        if (name !== current.name || email !== current.email) {
          await updateUserRef.current({ ...current, name, email });
        }
      })
      .catch(() => undefined);

    return () => {
      mountedRef.current = false;
    };
  }, [getValues, resetField]);

  const storeUser = useCallback(
    async (updated: UpdatedUser, save = updateUser): Promise<boolean> => {
      try {
        await save(updated);

        return true;
      } catch {
        Alert.alert(
          'Dados salvos no servidor',
          'Não foi possível atualizar os dados neste aparelho. Entre novamente para ver as mudanças.',
        );

        return false;
      }
    },
    [updateUser],
  );

  const handleSave = useCallback(
    async (data: ProfileFormData) => {
      if (busyRef.current) {
        return;
      }
      busyRef.current = true;
      saveStartedRef.current = true;
      setBusy('saving');
      const passwordChange = data.password ? startPasswordChange() : undefined;

      try {
        const payload: Record<string, string> = {
          name: data.name,
          email: data.email,
        };

        if (data.oldPassword) {
          payload.oldPassword = data.oldPassword;
        }

        if (data.password) {
          payload.password = data.password;
          payload.passwordConfirmation = data.passwordConfirmation;
        }

        let response;

        try {
          response = await api.put<UpdatedUser>('/profile', payload);
        } catch (error) {
          if (isUnauthorized(error)) {
            return;
          }

          const blocked = tooManyAttemptsMessage(error);
          const message = apiMessage(error);

          if (blocked) {
            Alert.alert('Muitas tentativas', blocked);
          } else if (message === 'Email already in use') {
            Alert.alert('Erro na atualização', 'Este e-mail já está em uso.');
          } else if (message === 'Old password does not match') {
            Alert.alert('Erro na atualização', 'A senha atual está incorreta.');
          } else if (
            message ===
            'You need to inform the old password to change the email'
          ) {
            Alert.alert(
              'Erro na atualização',
              'Informe a senha atual para trocar o e-mail.',
            );
          } else {
            Alert.alert(
              'Erro na atualização',
              'Ocorreu um erro ao atualizar o perfil, tente novamente.',
            );
          }

          return;
        }

        const stored = await storeUser(response.data, passwordChange?.save);

        if (stored && userRef.current) {
          Alert.alert('Perfil atualizado com sucesso!');
        }
        // Se a pessoa já saiu da tela durante o envio, não fecha outra por engano.
        if (navigation.isFocused()) {
          navigation.goBack();
        }
      } finally {
        passwordChange?.finish();
        busyRef.current = false;
        setBusy(null);
      }
    },
    [navigation, startPasswordChange, storeUser],
  );

  const uploadAvatar = useCallback(
    async (asset: ImagePicker.ImagePickerAsset) => {
      const type = resolveMimeType(asset);

      if (!EXTENSION_BY_MIME[type]) {
        Alert.alert('Imagem inválida', 'Use uma imagem JPEG, PNG ou WebP.');

        return;
      }

      if (asset.fileSize !== undefined && asset.fileSize > MAX_AVATAR_BYTES) {
        Alert.alert('Imagem muito grande', 'A imagem deve ter no máximo 2 MB.');

        return;
      }

      setBusy('uploading');

      const formData = new FormData();

      // Formato próprio do React Native para arquivos; o axios deixa o
      // Content-Type (com boundary) por conta do FormData nativo.
      formData.append('avatar', {
        uri: asset.uri,
        name: `avatar.${EXTENSION_BY_MIME[type]}`,
        type,
      } as unknown as Blob);

      try {
        const response = await api.patch<User>('/users/avatar', formData, {
          timeout: UPLOAD_TIMEOUT_MS,
        });

        await storeUser(response.data);
      } catch (error) {
        if (isUnauthorized(error)) {
          return;
        }

        if (isAxiosError(error) && error.response?.status === 413) {
          Alert.alert('Erro no envio', 'A imagem deve ter no máximo 2 MB.');
        } else {
          Alert.alert(
            'Erro no envio',
            'Ocorreu um erro ao atualizar a foto, tente novamente.',
          );
        }
      }
    },
    [storeUser],
  );

  const pickAvatar = useCallback(
    async (source: 'camera' | 'library') => {
      if (busyRef.current) {
        return;
      }
      busyRef.current = true;

      try {
        const options: ImagePicker.ImagePickerOptions = {
          mediaTypes: ['images'],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.6,
        };
        let result: ImagePicker.ImagePickerResult;

        if (source === 'camera') {
          const permission = await ImagePicker.requestCameraPermissionsAsync();

          if (!permission.granted) {
            Alert.alert(
              'Permissão negada',
              'Permita o acesso à câmera nas configurações do aparelho para tirar uma foto.',
            );

            return;
          }
          result = await ImagePicker.launchCameraAsync(options);
        } else {
          result = await ImagePicker.launchImageLibraryAsync(options);
        }

        if (result.canceled || !result.assets?.length) {
          return;
        }

        await uploadAvatar(result.assets[0]);
      } catch {
        Alert.alert('Erro', 'Não foi possível obter a foto, tente novamente.');
      } finally {
        busyRef.current = false;
        setBusy(null);
      }
    },
    [uploadAvatar],
  );

  const handleAvatarPress = useCallback(() => {
    if (busyRef.current) {
      return;
    }

    Alert.alert('Foto de perfil', 'Escolha a origem da foto', [
      { text: 'Câmera', onPress: () => void pickAvatar('camera') },
      { text: 'Galeria', onPress: () => void pickAvatar('library') },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  }, [pickAvatar]);

  const handleSignOut = useCallback(() => {
    Alert.alert('Sair', 'Deseja realmente sair da sua conta?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Sair',
        style: 'destructive',
        onPress: () => {
          signOut().catch(() =>
            Alert.alert(
              'Erro',
              'Não foi possível encerrar a sessão neste aparelho. Feche o app e saia novamente.',
            ),
          );
        },
      },
    ]);
  }, [signOut]);

  const submit = () => handleSubmit(handleSave)();
  const isBusy = busy !== null;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      enabled
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: top,
          paddingBottom: bottom,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <Container>
          <BackButton
            accessibilityRole="button"
            accessibilityLabel="Voltar"
            onPress={() => navigation.goBack()}
          >
            <Feather name="chevron-left" size={24} color="#999591" />
          </BackButton>

          <AvatarButton
            accessibilityRole="button"
            accessibilityLabel="Trocar foto de perfil"
            disabled={isBusy}
            onPress={handleAvatarPress}
          >
            <Avatar uri={user?.avatar_url} size={186} />
            {busy === 'uploading' && (
              <AvatarOverlay>
                <ActivityIndicator
                  size="large"
                  color="#ff9000"
                  accessibilityLabel="Enviando foto"
                />
              </AvatarOverlay>
            )}
          </AvatarButton>

          <View>
            <Title>Meu perfil</Title>
          </View>

          <Input
            control={control}
            autoCapitalize="words"
            name="name"
            icon="user"
            placeholder="Nome"
            returnKeyType="next"
            onSubmitEditing={() => emailInputRef.current?.focus()}
          />

          <Input
            control={control}
            ref={emailInputRef}
            containerStyle={{ marginTop: 8 }}
            autoCorrect={false}
            autoCapitalize="none"
            keyboardType="email-address"
            name="email"
            icon="mail"
            placeholder="E-mail"
            returnKeyType="next"
            onSubmitEditing={() => oldPasswordInputRef.current?.focus()}
          />

          <Input
            control={control}
            ref={oldPasswordInputRef}
            containerStyle={{ marginTop: 24 }}
            name="oldPassword"
            icon="lock"
            placeholder="Senha atual"
            secureTextEntry
            returnKeyType="next"
            textContentType="password"
            onSubmitEditing={() => passwordInputRef.current?.focus()}
          />

          <Input
            control={control}
            ref={passwordInputRef}
            containerStyle={{ marginTop: 8 }}
            name="password"
            icon="lock"
            placeholder="Nova senha"
            secureTextEntry
            returnKeyType="next"
            textContentType="newPassword"
            onSubmitEditing={() => confirmationInputRef.current?.focus()}
          />

          <Input
            control={control}
            ref={confirmationInputRef}
            containerStyle={{ marginTop: 8 }}
            name="passwordConfirmation"
            icon="lock"
            placeholder="Confirmar senha"
            secureTextEntry
            returnKeyType="send"
            textContentType="newPassword"
            onSubmitEditing={submit}
          />

          <Button
            disabled={isBusy}
            accessibilityState={{ busy: busy === 'saving', disabled: isBusy }}
            style={{ marginTop: 16 }}
            onPress={submit}
          >
            {busy === 'saving' ? 'Salvando...' : 'Confirmar mudanças'}
          </Button>

          <SignOutButton
            accessibilityRole="button"
            accessibilityState={{ disabled: isBusy }}
            disabled={isBusy}
            style={isBusy ? { opacity: 0.5 } : undefined}
            onPress={handleSignOut}
          >
            <SignOutText>Sair</SignOutText>
          </SignOutButton>

          <DeleteAccountButton
            accessibilityRole="button"
            accessibilityState={{ disabled: isBusy }}
            disabled={isBusy}
            style={isBusy ? { opacity: 0.5 } : undefined}
            onPress={() => navigation.navigate('DeleteAccount')}
          >
            <DeleteAccountText>Excluir minha conta</DeleteAccountText>
          </DeleteAccountButton>

          <PrivacyLink style={{ marginTop: 16 }} />
        </Container>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

export default Profile;
