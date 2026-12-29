import { act, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { AvisoWeb } from '@/components/ui';
import { cambiarIdioma } from '@/lib/i18n';
import { expectAccesible } from '../ayudas/accesibilidad';

describe('AvisoWeb', () => {
  beforeEach(async () => {
    await act(async () => cambiarIdioma('es'));
  });

  afterEach(() => {
    Platform.OS = 'ios';
    jest.restoreAllMocks();
  });

  it('en la web dice qué falta y enlaza al README', async () => {
    Platform.OS = 'web';
    await render(<AvisoWeb />);

    expect(screen.getByTestId('aviso-web')).toHaveTextContent(
      /Versión web de demostración: sin notificaciones y con las reservas guardadas en este navegador\. Para la experiencia completa usá el APK o Expo Go\./,
    );
    // Un <a> real: se abre con clic y con Enter, sin onPress.
    const enlace = screen.getByRole('link', { name: 'Más información' });
    expect(enlace).toHaveProp(
      'href',
      'https://github.com/Frandercc1234/purareserva-mobile#readme',
    );
    expect(enlace).toHaveProp('hrefAttrs', {
      target: '_blank',
      rel: 'noopener noreferrer',
    });
  });

  it('sigue el idioma', async () => {
    Platform.OS = 'web';
    await act(async () => cambiarIdioma('en'));
    await render(<AvisoWeb />);

    expect(screen.getByTestId('aviso-web')).toHaveTextContent(
      /Web demo version: no notifications/,
    );
    expect(screen.getByRole('link', { name: 'Learn more' })).toBeOnTheScreen();
  });

  it('no dibuja nada en iOS ni en Android', async () => {
    for (const os of ['ios', 'android'] as const) {
      Platform.OS = os;
      const { unmount } = await render(<AvisoWeb />);
      expect(screen.queryByTestId('aviso-web')).not.toBeOnTheScreen();
      await unmount();
    }
  });

  it('el enlace tiene rol y etiqueta', async () => {
    Platform.OS = 'web';
    await render(<AvisoWeb />);
    expectAccesible(screen);
  });
});
