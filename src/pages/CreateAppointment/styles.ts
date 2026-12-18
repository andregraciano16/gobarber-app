import { styled } from 'styled-components/native';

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

export const ProvidersContainer = styled.View`
  padding: 24px 0 8px;
`;

interface ProviderItemProps {
  $selected: boolean;
}

export const ProviderItem = styled.TouchableOpacity<ProviderItemProps>`
  background: ${props => (props.$selected ? '#ff9000' : '#3e3b47')};
  flex-direction: row;
  align-items: center;
  padding: 8px 12px;
  border-radius: 10px;
  margin-right: 16px;
`;

export const ProviderItemName = styled.Text<ProviderItemProps>`
  margin-left: 8px;
  font-size: 16px;
  font-family: 'RobotoSlab-Medium';
  color: ${props => (props.$selected ? '#232129' : '#f4ede8')};
`;

export const Section = styled.View`
  padding: 24px 24px 0;
`;

export const SectionTitle = styled.Text`
  color: #f4ede8;
  font-size: 24px;
  font-family: 'RobotoSlab-Medium';
  margin-bottom: 16px;
`;

export const SubTitle = styled.Text`
  color: #999591;
  font-size: 16px;
  font-family: 'RobotoSlab-Regular';
  margin: 8px 0;
`;

export const Message = styled.Text`
  color: #999591;
  font-size: 16px;
  font-family: 'RobotoSlab-Regular';
  text-align: center;
  margin: 16px 0;
`;

export const CalendarHeader = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
`;

export const MonthTitle = styled.Text`
  color: #f4ede8;
  font-size: 18px;
  font-family: 'RobotoSlab-Medium';
`;

export const WeekRow = styled.View`
  flex-direction: row;
`;

export const WeekdayCell = styled.View`
  width: 14.2857%;
  align-items: center;
  padding: 6px 0;
`;

export const WeekdayText = styled.Text`
  color: #999591;
  font-family: 'RobotoSlab-Medium';
`;

export const DayCell = styled.View`
  width: 14.2857%;
  align-items: center;
  padding: 2px;
`;

interface StateProps {
  $selected: boolean;
  $disabled: boolean;
}

export const DayButton = styled.TouchableOpacity<StateProps>`
  width: 40px;
  height: 40px;
  border-radius: 10px;
  align-items: center;
  justify-content: center;
  background: ${props => (props.$selected ? '#ff9000' : '#3e3b47')};
  opacity: ${props => (props.$disabled ? 0.3 : 1)};
`;

export const DayText = styled.Text<{ $selected: boolean }>`
  font-family: 'RobotoSlab-Regular';
  color: ${props => (props.$selected ? '#232129' : '#f4ede8')};
`;

export const HoursWrap = styled.View`
  flex-direction: row;
  flex-wrap: wrap;
`;

export const HourButton = styled.TouchableOpacity<StateProps>`
  padding: 12px;
  background: ${props => (props.$selected ? '#ff9000' : '#3e3b47')};
  border-radius: 10px;
  margin: 0 8px 8px 0;
  opacity: ${props => (props.$disabled ? 0.3 : 1)};
`;

export const HourText = styled.Text<{ $selected: boolean }>`
  font-family: 'RobotoSlab-Regular';
  color: ${props => (props.$selected ? '#232129' : '#f4ede8')};
`;

export const Footer = styled.View`
  padding: 24px;
`;
