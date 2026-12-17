import { styled } from 'styled-components/native';
import { FlatList, type FlatListProps } from 'react-native';

import type { Provider } from './index';

export const Container = styled.View`
  flex: 1;
`;

interface HeaderProps {
  $topInset: number;
}

export const Header = styled.View<HeaderProps>`
  padding: 24px;
  background: #28262e;
  padding-top: ${props => props.$topInset + 10}px;
  flex-direction: row;
  justify-content: space-between;
  align-items: center;
`;

export const HeaderTitle = styled.Text`
  color: #f4ede8;
  font-size: 20px;
  font-family: 'RobotoSlab-Regular';
  line-height: 28px;
`;

export const UserName = styled.Text`
  color: #ff9000;
  font-family: 'RobotoSlab-Medium';
`;

export const ProfileButton = styled.TouchableOpacity``;

export const UserAvatar = styled.Image`
  width: 56px;
  height: 56px;
  border-radius: 28px;
`;

export const ProvidersList = styled(
  FlatList as React.ComponentType<FlatListProps<Provider>>,
)``;
