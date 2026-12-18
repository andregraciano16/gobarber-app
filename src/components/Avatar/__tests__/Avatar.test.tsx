import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import Avatar from '..';

describe('Avatar', () => {
  it('mostra o ícone padrão sem uri', async () => {
    await render(<Avatar uri={null} size={56} />);

    expect(screen.getByTestId('avatar-fallback')).toBeOnTheScreen();
    expect(screen.queryByTestId('avatar-image')).toBeNull();
  });

  it('mostra o ícone quando a imagem falha e tenta de novo se a uri mudar', async () => {
    await render(
      <Avatar uri="https://cdn/a.png" size={56} accessibilityLabel="Foto" />,
    );
    expect(screen.getByRole('image', { name: 'Foto' })).toBeOnTheScreen();

    await fireEvent(screen.getByTestId('avatar-image'), 'error');
    expect(screen.getByTestId('avatar-fallback')).toBeOnTheScreen();

    await screen.rerender(<Avatar uri="https://cdn/b.png" size={56} />);
    expect(screen.getByTestId('avatar-image')).toHaveProp('source', {
      uri: 'https://cdn/b.png',
    });
  });
});
