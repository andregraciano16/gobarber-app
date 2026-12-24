import { styled } from 'styled-components/native';
import { FlatList, type FlatListProps } from 'react-native';

import type { Provider } from '../../types/provider';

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
  flex: 1;
  margin-right: 16px;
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

export const ProvidersList = styled(
  FlatList as React.ComponentType<FlatListProps<Provider>>,
)`
  flex: 1;
`;

export const CanceledNotice = styled.TouchableOpacity`
  border: 1px solid #c53030;
  border-radius: 10px;
  padding: 12px;
  margin-bottom: 32px;
`;

export const CanceledNoticeText = styled.Text`
  color: #f4ede8;
  font-family: 'RobotoSlab-Regular';
  text-align: center;
`;

export const ProvidersListTitle = styled.Text`
  color: #f4ede8;
  font-size: 24px;
  font-family: 'RobotoSlab-Medium';
  margin-bottom: 24px;
`;

export const ProviderCard = styled.TouchableOpacity`
  background: #3e3b47;
  border-radius: 10px;
  padding: 20px;
  margin-bottom: 16px;

  flex-direction: row;
  align-items: center;
`;

export const ProviderInfo = styled.View`
  flex: 1;
  margin-left: 20px;
`;

export const ProviderName = styled.Text`
  color: #f4ede8;
  font-size: 18px;
  font-family: 'RobotoSlab-Medium';
`;

export const ProviderMeta = styled.View`
  flex-direction: row;
  align-items: center;
  margin-top: 8px;
`;

export const ProviderMetaText = styled.Text`
  color: #999591;
  font-family: 'RobotoSlab-Regular';
  margin-left: 8px;
`;

export const Message = styled.Text`
  color: #999591;
  font-size: 16px;
  font-family: 'RobotoSlab-Regular';
  text-align: center;
  margin: 24px 0 16px;
`;
