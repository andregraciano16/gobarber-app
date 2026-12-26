import React, { useCallback, useRef } from 'react';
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
import { useAuth } from '../../hooks/auth';
import { tooManyAttemptsMessage } from '../../services/api';
import type { AuthScreenProps } from '../../routes/types';
import logoImg from '../../assets/logo.png';
import { signInSchema, type SignInFormData } from './schema';
import {
  Container,
  Form,
  Title,
  ForgotPassword,
  ForgotPasswordText,
  CreateAccountButton,
  CreateAccountButtonText,
} from './styles';

const SignIn: React.FC<AuthScreenProps<'SignIn'>> = ({ navigation }) => {
  const passwordInputRef = useRef<TextInputInstance>(null);
  const { bottom } = useSafeAreaInsets();
  const { signIn } = useAuth();

  const { control, handleSubmit, getValues } = useForm<SignInFormData>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  });

  const handleSignIn = useCallback(
    async (data: SignInFormData) => {
      try {
        await signIn({ email: data.email, password: data.password });
      } catch (error) {
        const blocked = tooManyAttemptsMessage(error);

        if (blocked) {
          Alert.alert('Muitas tentativas', blocked);
        } else if (isAxiosError(error) && !error.response) {
          Alert.alert(
            'Erro na autenticação',
            'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
          );
        } else {
          Alert.alert(
            'Erro na autenticação',
            'Ocorreu um erro ao fazer login, cheque as credenciais',
          );
        }
      }
    },
    [signIn],
  );

  const submit = handleSubmit(handleSignIn);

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
            <Title>Faça seu logon</Title>
          </View>

          <Form>
            <Input
              control={control}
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
              onSubmitEditing={() => submit()}
            />

            <Button onPress={() => submit()}>Entrar</Button>
          </Form>

          <ForgotPassword
            onPress={() =>
              navigation.navigate('ForgotPassword', {
                email: getValues('email'),
              })
            }
          >
            <ForgotPasswordText>Esqueci minha senha</ForgotPasswordText>
          </ForgotPassword>

          <PrivacyLink style={{ marginTop: 16 }} />
        </Container>
      </ScrollView>

      <CreateAccountButton
        $bottomInset={bottom}
        onPress={() => navigation.navigate('SignUp')}
      >
        <Feather name="log-in" size={20} color="#ff9000" />
        <CreateAccountButtonText>Criar uma conta</CreateAccountButtonText>
      </CreateAccountButton>
    </KeyboardAvoidingView>
  );
};

export default SignIn;
