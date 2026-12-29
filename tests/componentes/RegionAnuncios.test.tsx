import { act, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { RegionAnuncios } from '@/components/ui';
import { anunciar } from '@/lib/anuncios';

describe('RegionAnuncios', () => {
  afterEach(() => {
    Platform.OS = 'ios';
  });

  it('en la web es una región aria-live educada y atómica, fuera de la vista', async () => {
    Platform.OS = 'web';
    await render(<RegionAnuncios />);

    const region = screen.getByTestId('region-anuncios');
    expect(region).toHaveProp('aria-live', 'polite');
    expect(region).toHaveProp('aria-atomic', true);
    expect(region).toHaveProp('role', 'status');
  });

  it('muestra lo que se anuncia, una sola vez, y cambia aunque el mensaje se repita', async () => {
    Platform.OS = 'web';
    await render(<RegionAnuncios />);
    const region = screen.getByTestId('region-anuncios');

    await act(async () => anunciar('Revisá: nombre, correo'));
    expect(region).toHaveTextContent('Revisá: nombre, correo');
    const antes = JSON.stringify(screen.toJSON());

    await act(async () => anunciar('Revisá: nombre, correo'));
    expect(region).toHaveTextContent('Revisá: nombre, correo');
    expect(JSON.stringify(screen.toJSON())).not.toBe(antes);
    // Un solo texto en la región: nada de anuncios acumulados.
    expect(screen.getAllByText(/Revisá/)).toHaveLength(1);
  });

  it('en iOS y Android no dibuja nada', async () => {
    for (const os of ['ios', 'android'] as const) {
      Platform.OS = os;
      const { unmount } = await render(<RegionAnuncios />);
      expect(screen.queryByTestId('region-anuncios')).not.toBeOnTheScreen();
      await unmount();
    }
  });
});
