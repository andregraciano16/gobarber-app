import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { usePreventRemove } from '@react-navigation/native';
import { isAxiosError } from 'axios';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Button from '../../components/Button';
import Input from '../../components/Input';
import PrivacyLink from '../../components/PrivacyLink';
import { useAuth } from '../../hooks/auth';
import api, {
  isUnauthorized,
  tooManyAttemptsMessage,
} from '../../services/api';
import type { AppScreenProps } from '../../routes/types';
import { resetCancellations } from '../MyAppointments/cancellations';
import { deleteAccountSchema, type DeleteAccountFormData } from './schema';
import {
  BackButton,
  Container,
  Highlight,
  Paragraph,
  Title,
} from './styles';

interface DeletionSummary {
  as_client: number;
  as_provider: number;
}

const UNKNOWN_RESULT =
  'A conta pode ter sido excluída. Entre de novo para conferir.';

/** `undefined` no 401: quem avisa é o encerramento de sessão. */
function deletionError(
  error: unknown,
): { title: string; message: string } | undefined {
  if (isUnauthorized(error)) {
    return undefined;
  }

  const blocked = tooManyAttemptsMessage(error);

  if (blocked) {
    return { title: 'Muitas tentativas', message: blocked };
  }

  const response = isAxiosError(error) ? error.response : undefined;

  if (!response || response.status >= 500) {
    return { title: 'Erro na exclusão', message: UNKNOWN_RESULT };
  }

  if (response.status === 404) {
    return {
      title: 'Exclusão indisponível',
      message:
        'O servidor ainda não permite excluir a conta. Tente novamente mais tarde.',
    };
  }

  const message = (response.data as { message?: unknown } | undefined)?.message;

  return {
    title: 'Erro na exclusão',
    message:
      response.status === 400 && message === 'Old password does not match'
        ? 'A senha está incorreta.'
        : 'Não foi possível excluir a conta. Tente novamente.',
  };
}

function summaryLines(summary: DeletionSummary | undefined): string[] {
  const lines: string[] = [];
  const client = summary?.as_client ?? 0;
  const provider = summary?.as_provider ?? 0;

  if (client > 0) {
    lines.push(
      client === 1
        ? '1 agendamento seu como cliente será cancelado.'
        : `${client} agendamentos seus como cliente serão cancelados.`,
    );
  }

  if (provider > 0) {
    lines.push(
      provider === 1
        ? '1 agendamento de cliente com você como cabeleireiro será cancelado.'
        : `${provider} agendamentos de clientes com você como cabeleireiro serão cancelados.`,
    );
  }

  return lines;
}

const DeleteAccount: React.FC<AppScreenProps<'DeleteAccount'>> = ({
  navigation,
}) => {
  const { startAccountDeletion } = useAuth();
  const { top, bottom } = useSafeAreaInsets();
  const [summary, setSummary] = useState<DeletionSummary | undefined>();
  // Travas síncronas: um diálogo por vez e um envio por vez.
  const confirmingRef = useRef(false);
  const sendingRef = useRef(false);
  const [sending, setSending] = useState(false);

  const { control, handleSubmit, resetField } = useForm<DeleteAccountFormData>(
    {
      resolver: zodResolver(deleteAccountSchema),
      defaultValues: { password: '' },
    },
  );

  // Sair no meio do envio esconderia o resultado (gesto, botão e voltar).
  usePreventRemove(sending, () => undefined);

  useEffect(() => {
    let cancelled = false;

    api
      .get<DeletionSummary>('/profile/deletion')
      .then(response => {
        if (!cancelled) {
          setSummary(response.data);
        }
      })
      // Só informativo: a falha não impede a exclusão.
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, []);

  const deleteAccount = useCallback(
    async (password: string) => {
      if (sendingRef.current) {
        return;
      }
      sendingRef.current = true;
      setSending(true);
      const deletion = startAccountDeletion();

      try {
        try {
          await api.post('/profile/deletion', { password });
        } catch (error) {
          const failure = deletionError(error);

          if (failure) {
            if (failure.message === 'A senha está incorreta.') {
              resetField('password');
            }

            Alert.alert(failure.title, failure.message);
          }

          return;
        }

        resetCancellations();
        // A sessão em memória acaba na hora; uma falha ao limpar o
        // armazenamento não muda o aviso, pois a conta já não existe.
        deletion.signOut().catch(() => undefined);
        Alert.alert('Conta excluída');
      } finally {
        deletion.finish();
        sendingRef.current = false;
        setSending(false);
      }
    },
    [resetField, startAccountDeletion],
  );

  const confirmDeletion = useCallback(
    ({ password }: DeleteAccountFormData) => {
      if (confirmingRef.current || sendingRef.current) {
        return;
      }
      confirmingRef.current = true;

      Alert.alert(
        'Excluir minha conta',
        'Isso não pode ser desfeito. Deseja excluir a conta?',
        [
          {
            text: 'Cancelar',
            style: 'cancel',
            onPress: () => {
              confirmingRef.current = false;
            },
          },
          {
            text: 'Excluir',
            style: 'destructive',
            onPress: () => {
              confirmingRef.current = false;
              void deleteAccount(password);
            },
          },
        ],
      );
    },
    [deleteAccount],
  );

  const submit = () => handleSubmit(confirmDeletion)();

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
            accessibilityState={{ disabled: sending }}
            disabled={sending}
            onPress={() => navigation.goBack()}
          >
            <Feather name="chevron-left" size={24} color="#999591" />
          </BackButton>

          <Title accessibilityRole="header">Excluir minha conta</Title>

          <Paragraph>
            Seu nome, e-mail, senha e foto são apagados na hora.
          </Paragraph>
          <Paragraph>
            Os cortes futuros são cancelados e a outra pessoa é avisada. Os
            cortes passados continuam no histórico, sem seu nome, e-mail ou foto.
          </Paragraph>
          <Paragraph>
            O e-mail poderá ser usado em um novo cadastro, que começa do zero.
          </Paragraph>

          {summaryLines(summary).map(line => (
            <Paragraph key={line}>{line}</Paragraph>
          ))}

          <Highlight>Não dá para desfazer.</Highlight>

          <Input
            control={control}
            name="password"
            icon="lock"
            placeholder="Senha"
            accessibilityLabel="Senha"
            secureTextEntry
            textContentType="password"
            returnKeyType="send"
            editable={!sending}
            onSubmitEditing={submit}
          />

          <Button
            disabled={sending}
            accessibilityState={{ busy: sending, disabled: sending }}
            style={{ marginTop: 16 }}
            onPress={submit}
          >
            {sending ? 'Excluindo...' : 'Excluir minha conta'}
          </Button>

          <PrivacyLink style={{ marginTop: 16 }} />
        </Container>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

export default DeleteAccount;
