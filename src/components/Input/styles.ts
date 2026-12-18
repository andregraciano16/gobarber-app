import { styled, css } from 'styled-components/native';
import Feather from '@expo/vector-icons/Feather';

interface ContainerProps {
  $isFocused: boolean;
  $isErrored: boolean;
}

export const Wrapper = styled.View`
  width: 100%;
  margin-bottom: 8px;
`;

export const Container = styled.View<ContainerProps>`
  width: 100%;
  height: 60px;
  padding: 0 10px;
  background: #232129;
  border-radius: 10px;
  border-width: 2px;
  border-color: #232129;

  flex-direction: row;
  align-items: center;

  ${props =>
    props.$isErrored &&
    css`
      border-color: #c53030;
    `}

  ${props =>
    props.$isFocused &&
    css`
      border-color: #ff9000;
    `}
`;

export const TextInput = styled.TextInput`
  flex: 1;
  color: #fff;
  font-size: 16px;
  font-family: 'RobotoSlab-Regular';
`;

export const ErrorText = styled.Text`
  color: #f56565;
  font-size: 14px;
  font-family: 'RobotoSlab-Regular';
  margin-top: 4px;
`;

export const Icon = styled(Feather)`
  margin-right: 16px;
`;
