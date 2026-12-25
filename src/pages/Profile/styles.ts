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

export const AvatarButton = styled.TouchableOpacity`
  align-self: center;
  margin-top: 8px;
`;

export const AvatarOverlay = styled.View`
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  border-radius: 93px;
  background: rgba(49, 46, 56, 0.6);
  align-items: center;
  justify-content: center;
`;

export const Title = styled.Text`
  font-size: 20px;
  color: #f4ede8;
  font-family: 'RobotoSlab-Medium';
  margin: 24px 0;
`;

export const SignOutButton = styled.TouchableOpacity`
  align-self: center;
  margin-top: 24px;
  padding: 8px 16px;
`;

export const SignOutText = styled.Text`
  color: #999591;
  font-size: 16px;
  font-family: 'RobotoSlab-Regular';
`;

export const DeleteAccountButton = styled.TouchableOpacity`
  align-self: center;
  margin-top: 8px;
  padding: 8px 16px;
`;

export const DeleteAccountText = styled.Text`
  color: #f56565;
  font-size: 14px;
  font-family: 'RobotoSlab-Regular';
`;
