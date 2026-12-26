import { styled } from 'styled-components/native';
import { Platform } from 'react-native';

interface BottomInsetProps {
  $bottomInset: number;
}

// O espaço de baixo deixa o fim do conteúdo acima do botão fixo do rodapé.
export const Container = styled.View<BottomInsetProps>`
  flex: 1;
  align-items: center;
  justify-content: center;
  padding: 0 30px
    ${props => (Platform.OS === 'android' ? 150 : 72 + props.$bottomInset)}px;
`;

export const Form = styled.View`
  width: 100%;
`;

export const Title = styled.Text`
  font-size: 24px;
  color: #f4ede8;
  font-family: 'RobotoSlab-Medium';
  margin: 64px 0 24px;
`;

export const ForgotPassword = styled.TouchableOpacity`
  margin-top: 24px;
`;

export const ForgotPasswordText = styled.Text`
  color: #f4ede8;
  font-size: 16px;
  font-family: 'RobotoSlab-Regular';
`;

export const CreateAccountButton = styled.TouchableOpacity<BottomInsetProps>`
  position: absolute;
  left: 0;
  bottom: 0;
  right: 0;
  background: #312e38;
  border-top-width: 1px;
  border-color: #232129;
  padding: 16px 0 ${props => 16 + props.$bottomInset}px;

  justify-content: center;
  align-items: center;
  flex-direction: row;
`;

export const CreateAccountButtonText = styled.Text`
  color: #ff9000;
  font-size: 18px;
  font-family: 'RobotoSlab-Regular';
  margin-left: 16px;
`;
