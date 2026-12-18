import { styled } from 'styled-components/native';

export const Container = styled.View`
  flex: 1;
  justify-content: center;
  align-items: center;
  padding: 0 40px;
`;

export const Title = styled.Text`
  font-size: 32px;
  color: #f4ede8;
  font-family: 'RobotoSlab-Medium';
  margin-top: 48px;
  text-align: center;
`;

export const Description = styled.Text`
  font-size: 18px;
  font-family: 'RobotoSlab-Regular';
  color: #999591;
  margin-top: 16px;
  text-align: center;
`;

export const ButtonWrapper = styled.View`
  align-self: stretch;
  margin-top: 40px;
`;
