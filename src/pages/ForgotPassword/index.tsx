import React, { useCallback, useRef, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { isAxiosError } from 'axios';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Button from '../../components/Button';
import Input from '../../components/Input';
import api, { tooManyAttemptsMessage } from '../../services/api';
import type { AuthScreenProps } from '../../routes/types';
import logoImg from '../../assets/logo.png';
import { forgotPasswordSchema, type ForgotPasswordFormData } from './schema';
import {
  Container,
  Form,
  Title,
  BackToSignIn,
  BackToSignInText,
} from './styles';

const ForgotPassword: React.FC<AuthScreenProps<'ForgotPassword'>> = ({
  navigation,
  route,
}) => {
  const { bottom } = useSafeAreaInsets();

  // Trava síncrona: cada pedido gasta o limite por hora da API.
  const sendingRef = useRef(false);
  const [sending, setSending] = useState(false);

  const { control, handleSubmit } = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: route.params?.email ?? '' },
  });

  const handleForgotPassword = useCallback(
    async (data: ForgotPasswordFormData) => {
      if (sendingRef.current) {
        return;
      }

      sendingRef.current = true;
      setSending(true);

      try {
        await api.post('/password/forgot', { email: data.email });

        // Se a pessoa já saiu da tela durante o envio, não avisa nem navega.
        if (!navigation.isFocused()) {
          return;
        }

        // A trava fica fechada: a tela está de saída.
        Alert.alert(
          'E-mail de recuperação de senha',
          'Se o e-mail estiver cadastrado, enviaremos um link de recuperação. O link abre no navegador, e é lá que você escolhe a nova senha.',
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
        } else if (isAxiosError(error) && !error.response) {
          Alert.alert(
            'Erro na recuperação de senha',
            'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
          );
        } else {
          Alert.alert(
            'Erro na recuperação de senha',
            'Ocorreu um erro ao pedir a recuperação de senha, tente novamente',
          );
        }
      }
    },
    [navigation],
  );

  const submit = () => handleSubmit(handleForgotPassword)();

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
        <Container>
          <Image source={logoImg} />

          <View>
            <Title>Recupere sua senha</Title>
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
              returnKeyType="send"
              onSubmitEditing={() => submit()}
            />

            <Button
              disabled={sending}
              accessibilityState={{ busy: sending, disabled: sending }}
              onPress={() => submit()}
            >
              {sending ? 'Enviando...' : 'Recuperar'}
            </Button>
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

export default ForgotPassword;
