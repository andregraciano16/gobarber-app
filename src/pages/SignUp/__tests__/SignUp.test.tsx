import React from 'react';
import { render, screen, userEvent } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import SignUp from '..';
import api from '../../../services/api';
import type { AuthScreenProps } from '../../../routes/types';

const navigation = { navigate: jest.fn(), goBack: jest.fn() };

async function renderSignUp() {
  const props = {
    navigation,
    route: { key: 'SignUp', name: 'SignUp' },
  } as unknown as AuthScreenProps<'SignUp'>;

  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 640 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <SignUp {...props} />
    </SafeAreaProvider>,
  );
}

describe('SignUp', () => {
  it('e-mail inválido marca o campo e não chama a API', async () => {
    const post = jest.spyOn(api, 'post');
    const user = userEvent.setup();
    await renderSignUp();

    await user.type(screen.getByPlaceholderText('Nome'), 'João');
    await user.type(screen.getByPlaceholderText('E-mail'), 'email-invalido');
    await user.type(screen.getByPlaceholderText('Senha'), '123456');
    await user.press(screen.getByRole('button', { name: 'Cadastrar' }));

    expect(screen.getByTestId('input-email')).toHaveStyle({
      borderColor: '#c53030',
    });
    expect(screen.getByTestId('input-name')).not.toHaveStyle({
      borderColor: '#c53030',
    });
    expect(post).not.toHaveBeenCalled();
  });
});
