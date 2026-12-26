import React, { useCallback, useRef } from 'react';
import { Alert, Linking, type StyleProp, type ViewStyle } from 'react-native';

import { resolveWebUrl } from '../../utils/resolveWebUrl';
import { Container, LinkText } from './styles';

// Toques repetidos neste intervalo contam como um só.
const REPEAT_PRESS_MS = 1000;

interface PrivacyLinkProps {
  children?: string;
  style?: StyleProp<ViewStyle>;
}

const PrivacyLink: React.FC<PrivacyLinkProps> = ({
  children = 'Política de Privacidade',
  style,
}) => {
  const openingRef = useRef(false);
  const lastPressRef = useRef(0);

  const open = useCallback(async () => {
    const now = Date.now();

    if (openingRef.current || now - lastPressRef.current < REPEAT_PRESS_MS) {
      return;
    }
    lastPressRef.current = now;

    // O Metro só substitui a variável escrita literalmente assim.
    const webUrl = resolveWebUrl(process.env.EXPO_PUBLIC_WEB_URL, __DEV__);

    if (!webUrl) {
      Alert.alert(
        'Política de Privacidade indisponível',
        'O endereço da página não está configurado neste aplicativo.',
      );

      return;
    }

    const url = `${webUrl}/privacidade`;
    openingRef.current = true;

    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert(
        'Não foi possível abrir a página',
        `Digite este endereço no navegador:\n${url}`,
      );
    } finally {
      openingRef.current = false;
    }
  }, []);

  return (
    <Container accessibilityRole="link" style={style} onPress={open}>
      <LinkText>{children}</LinkText>
    </Container>
  );
};

export default PrivacyLink;
