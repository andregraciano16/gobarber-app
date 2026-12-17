import React from 'react';
import type { PressableProps } from 'react-native';

import { Container, ButtonText } from './styles';

interface ButtonProps extends Omit<PressableProps, 'children'> {
  children: string;
}

const Button: React.FC<ButtonProps> = ({ children, style, ...rest }) => (
  <Container
    accessibilityRole="button"
    style={state => [
      { opacity: state.pressed ? 0.8 : 1 },
      typeof style === 'function' ? style(state) : style,
    ]}
    {...rest}
  >
    <ButtonText>{children}</ButtonText>
  </Container>
);

export default Button;
