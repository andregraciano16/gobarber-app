import React from 'react';
import { render, screen } from '@testing-library/react-native';

import Avatar from '..';
import { API_URL } from '../../../services/api';

const apiOrigin = new URL(API_URL).origin;

describe('Avatar - origem da URL (critério 10)', () => {
  it.each([undefined, null, '', '   '])(
    'uri %p mostra o avatar padrão e nenhuma imagem',
    async uri => {
      await render(<Avatar uri={uri} size={56} />);

      expect(screen.getByTestId('avatar-fallback')).toBeOnTheScreen();
      expect(screen.queryByTestId('avatar-image')).toBeNull();
    },
  );

  it.each(['http://localhost:3333', 'http://127.0.0.1:3333', 'https://localhost'])(
    'troca %s pela origem de API_URL ao renderizar',
    async origin => {
      await render(<Avatar uri={`${origin}/files/a.png?v=2`} size={56} />);

      expect(screen.getByTestId('avatar-image')).toHaveProp('source', {
        uri: `${apiOrigin}/files/a.png?v=2`,
      });
    },
  );

  it('mantém URL externa intacta', async () => {
    await render(<Avatar uri="https://cdn.exemplo.com/a.png" size={56} />);

    expect(screen.getByTestId('avatar-image')).toHaveProp('source', {
      uri: 'https://cdn.exemplo.com/a.png',
    });
  });
});
