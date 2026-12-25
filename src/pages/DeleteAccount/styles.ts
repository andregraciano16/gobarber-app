import { styled } from 'styled-components/native';

export const Container = styled.View`
  flex: 1;
  padding: 0 30px 40px;
`;

export const BackButton = styled.TouchableOpacity`
  margin-top: 8px;
  align-self: flex-start;
  padding: 8px 8px 8px 0;
`;

export const Title = styled.Text`
  font-size: 20px;
  color: #f4ede8;
  font-family: 'RobotoSlab-Medium';
  margin: 24px 0 16px;
`;

export const Paragraph = styled.Text`
  color: #999591;
  font-size: 16px;
  font-family: 'RobotoSlab-Regular';
  margin-bottom: 12px;
`;

export const Highlight = styled.Text`
  color: #f56565;
  font-size: 16px;
  font-family: 'RobotoSlab-Medium';
  margin-bottom: 24px;
`;
