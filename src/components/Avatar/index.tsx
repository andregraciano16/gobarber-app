import React, { useState } from 'react';
import Feather from '@expo/vector-icons/Feather';

import { resolveAvatarUrl } from '../../utils/resolveAvatarUrl';
import { Container, Picture } from './styles';

interface AvatarProps {
  uri: string | null | undefined;
  size: number;
  /** Omita quando o avatar for decorativo (ex.: nome já visível ao lado). */
  accessibilityLabel?: string;
}

interface AvatarContentProps {
  source: string | null;
  size: number;
}

const AvatarContent: React.FC<AvatarContentProps> = ({ source, size }) => {
  const [hasFailed, setHasFailed] = useState(false);

  if (!source || hasFailed) {
    return (
      <Feather
        testID="avatar-fallback"
        name="user"
        size={size / 2}
        color="#999591"
      />
    );
  }

  return (
    <Picture
      testID="avatar-image"
      $size={size}
      source={{ uri: source }}
      onError={() => setHasFailed(true)}
    />
  );
};

const Avatar: React.FC<AvatarProps> = ({ uri, size, accessibilityLabel }) => {
  const source = resolveAvatarUrl(uri);

  return (
    <Container
      $size={size}
      accessible={!!accessibilityLabel}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
    >
      {/* A key reinicia o estado de falha sempre que a imagem muda. */}
      <AvatarContent key={source} source={source} size={size} />
    </Container>
  );
};

export default Avatar;
