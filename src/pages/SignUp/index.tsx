import React, { useCallback, useRef, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  type TextInputInstance,
  View,
} from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { isAxiosError } from 'axios';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Button from '../../components/Button';
import Input from '../../components/Input';
import PrivacyLink from '../../components/PrivacyLink';
import api, { tooManyAttemptsMessage } from '../../services/api';
import type { AuthScreenProps } from '../../routes/types';
import logoImg from '../../assets/logo.png';
import { signUpSchema, type SignUpFormData } from './schema';
import {
  Container,
  Form,
  Title,
  BackToSignIn,
  BackToSignInText,
} from './styles';

function apiMessage(error: unknown): string | undefined {
  return isAxiosError(error) && error.response?.status === 400
    ? (error.response.data as { message?: string } | undefined)?.message
    : undefined;
}

const SignUp: React.FC<AuthScreenProps<'SignUp'>> = ({ navigation }) => {
  const emailInputRef = useRef<TextInputInstance>(null);
  const passwordInputRef = useRef<TextInputInstance>(null);
  const { bottom } = useSafeAreaInsets();

  // Trava síncrona: cada pedido gasta o limite por hora da API.
  const sendingRef = useRef(false);
  const [sending, setSending] = useState(false);

  const { control, handleSubmit } = useForm<SignUpFormData>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { name: '', email: '', password: '' },
  });

  const handleSignUp = useCallback(
    async (data: SignUpFormData) => {
      if (sendingRef.current) {
        return;
      }

      sendingRef.current = true;
      setSending(true);

      try {
        await api.post('/users', data);

        // Se a pessoa já saiu da tela durante o envio, não avisa nem navega.
        if (!navigation.isFocused()) {
          return;
        }

        // A trava fica fechada: a tela está de saída.
        Alert.alert(
          'Cadastro realizado com sucesso!',
          'Você já pode fazer login na aplicação.',
        );
        navigation.goBack();
      } catch (error) {
        sendingRef.current = false;
        setSending(false);

        if (!navigation.isFocused()) {
          return;
        }

        const blocked = tooManyAttemptsMessage(error);

        if (blocked) {
          Alert.alert('Muitas tentativas', blocked);
        } else if (
          apiMessage(error)?.trim() === 'Email address already used.'
        ) {
          Alert.alert(
            'Erro no cadastro',
            'Este e-mail já tem cadastro. Entre na sua conta ou use Esqueci minha senha.',
          );
        } else if (isAxiosError(error) && !error.response) {
          Alert.alert(
            'Erro no cadastro',
            'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
          );
        } else {
          Alert.alert(
            'Erro no cadastro',
            'Ocorreu um erro ao fazer cadastro, tente novamente',
          );
        }
      }
    },
    [navigation],
  );

  const submit = () => handleSubmit(handleSignUp)();

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      enabled
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        <Container $bottomInset={bottom}>
          <Image source={logoImg} />

          <View>
            <Title>Crie sua conta</Title>
          </View>

          <Form>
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
              autoCorrect={false}
              autoCapitalize="none"
              keyboardType="email-address"
              name="email"
              icon="mail"
              placeholder="E-mail"
              returnKeyType="next"
              onSubmitEditing={() => passwordInputRef.current?.focus()}
            />

            <Input
              control={control}
              ref={passwordInputRef}
              name="password"
              icon="lock"
              placeholder="Senha"
              secureTextEntry
              returnKeyType="send"
              textContentType="newPassword"
              onSubmitEditing={() => submit()}
            />

            <Button
              disabled={sending}
              accessibilityState={{ busy: sending, disabled: sending }}
              onPress={() => submit()}
            >
              {sending ? 'Enviando...' : 'Cadastrar'}
            </Button>

            <PrivacyLink style={{ marginTop: 8 }}>
              Saiba como usamos seus dados na Política de Privacidade.
            </PrivacyLink>
          </Form>
        </Container>
      </ScrollView>

      <BackToSignIn
        $bottomInset={bottom}
        onPress={() => navigation.goBack()}
      >
        <Feather name="arrow-left" size={20} color="#fff" />
        <BackToSignInText>Voltar para logon</BackToSignInText>
      </BackToSignIn>
    </KeyboardAvoidingView>
  );
};

export default SignUp;
