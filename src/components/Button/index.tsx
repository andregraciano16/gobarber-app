import React from 'react';
import type { PressableProps } from 'react-native';

import { Container, ButtonText } from './styles';

interface ButtonProps extends Omit<PressableProps, 'children'> {
  children: string;
}

const Button: React.FC<ButtonProps> = ({ children, style, disabled, ...rest }) => (
  <Container
    accessibilityRole="button"
    disabled={disabled}
    style={state => [
      { opacity: disabled ? 0.5 : state.pressed ? 0.8 : 1 },
      typeof style === 'function' ? style(state) : style,
    ]}
    {...rest}
  >
    <ButtonText>{children}</ButtonText>
  </Container>
);

export default Button;
