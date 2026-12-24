import { styled } from 'styled-components/native';
import { FlatList, type FlatListProps } from 'react-native';

import type { Appointment } from '../../types/appointment';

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
  align-items: center;
`;

export const IconButton = styled.TouchableOpacity`
  padding: 8px;
`;

export const HeaderTitle = styled.Text`
  flex: 1;
  margin-left: 16px;
  color: #f4ede8;
  font-size: 20px;
  font-family: 'RobotoSlab-Medium';
`;

export const AppointmentsList = styled(
  FlatList as React.ComponentType<FlatListProps<Appointment>>,
)`
  flex: 1;
`;

export const Card = styled.View`
  background: #3e3b47;
  border-radius: 10px;
  padding: 20px;
  margin-bottom: 16px;
`;

export const CardRow = styled.View`
  flex-direction: row;
  align-items: center;
`;

export const CardInfo = styled.View`
  flex: 1;
  margin-left: 20px;
`;

export const ProviderName = styled.Text`
  color: #f4ede8;
  font-size: 18px;
  font-family: 'RobotoSlab-Medium';
`;

export const DateText = styled.Text`
  color: #999591;
  font-family: 'RobotoSlab-Regular';
  margin-top: 8px;
`;

export const Notice = styled.Text`
  color: #999591;
  font-family: 'RobotoSlab-Regular';
  margin-top: 16px;
`;

export const Message = styled.Text`
  color: #999591;
  font-size: 16px;
  font-family: 'RobotoSlab-Regular';
  text-align: center;
  margin: 24px 0 16px;
`;
