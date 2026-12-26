import React from 'react';
import { Alert, Linking } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import PrivacyLink from '..';

const link = () =>
  screen.getByRole('link', { name: 'Política de Privacidade' });

describe('PrivacyLink', () => {
  const original = process.env.EXPO_PUBLIC_WEB_URL;
  let openURL: jest.SpyInstance;
  let alert: jest.SpyInstance;
  let now: jest.SpyInstance;

  beforeEach(() => {
    // openURL já é um mock do preset: o restore não zera as chamadas dele.
    jest.clearAllMocks();
    process.env.EXPO_PUBLIC_WEB_URL = 'https://web.exemplo.com/';
    openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    now = jest.spyOn(Date, 'now').mockReturnValue(10_000);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    process.env.EXPO_PUBLIC_WEB_URL = original;
    if (original === undefined) {
      delete process.env.EXPO_PUBLIC_WEB_URL;
    }
  });

  it('abre a página de privacidade da web', async () => {
    await render(<PrivacyLink />);

    await fireEvent.press(link());

    expect(openURL).toHaveBeenCalledWith(
      'https://web.exemplo.com/privacidade',
    );
    expect(alert).not.toHaveBeenCalled();
  });

  it('mostra o endereço quando a abertura falha', async () => {
    openURL.mockRejectedValue(new Error('sem navegador'));
    await render(<PrivacyLink />);

    await fireEvent.press(link());

    expect(alert).toHaveBeenCalledWith(
      'Não foi possível abrir a página',
      'Digite este endereço no navegador:\nhttps://web.exemplo.com/privacidade',
    );
  });

  it('avisa e não tenta abrir sem o endereço', async () => {
    delete process.env.EXPO_PUBLIC_WEB_URL;
    await render(<PrivacyLink />);

    await fireEvent.press(link());

    expect(openURL).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith(
      'Política de Privacidade indisponível',
      'O endereço da página não está configurado neste aplicativo.',
    );
  });

  it('ignora toques repetidos rápidos e aceita um novo depois', async () => {
    await render(<PrivacyLink />);

    await fireEvent.press(link());
    await fireEvent.press(link());
    expect(openURL).toHaveBeenCalledTimes(1);

    now.mockReturnValue(11_000);
    await fireEvent.press(link());
    expect(openURL).toHaveBeenCalledTimes(2);
  });

  it('não chama de novo enquanto a abertura não termina', async () => {
    let finish: () => void = () => undefined;
    openURL.mockReturnValue(
      new Promise<void>(resolve => {
        finish = resolve;
      }),
    );
    await render(<PrivacyLink />);

    // Sem await: o press só termina quando a abertura termina.
    const first = fireEvent.press(link());
    now.mockReturnValue(20_000);
    const second = fireEvent.press(link());
    expect(openURL).toHaveBeenCalledTimes(1);

    finish();
    await Promise.all([first, second]);

    now.mockReturnValue(30_000);
    await fireEvent.press(link());
    expect(openURL).toHaveBeenCalledTimes(2);
  });
});
