import { styled } from 'styled-components/native';

interface SizeProps {
  $size: number;
}

export const Container = styled.View<SizeProps>`
  width: ${props => props.$size}px;
  height: ${props => props.$size}px;
  border-radius: ${props => props.$size / 2}px;
  background: #232129;
  overflow: hidden;

  justify-content: center;
  align-items: center;
`;

export const Picture = styled.Image<SizeProps>`
  width: ${props => props.$size}px;
  height: ${props => props.$size}px;
`;
