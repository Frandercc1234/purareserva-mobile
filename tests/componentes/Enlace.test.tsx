import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, Text } from 'react-native';
import { Enlace } from '@/components/ui';
import { TourCard } from '@/components/tour/TourCard';
import { canopy } from './fixtures';

const DESTINO = {
  pathname: '/tour/[negocio]/[tour]',
  params: { negocio: 'aventuras-rincon', tour: 'canopy-rincon' },
} as const;

afterEach(() => {
  Platform.OS = 'ios';
});

describe('Enlace', () => {
  it('en la web es un enlace con href real, rol link y activa onPress con un clic simple', async () => {
    Platform.OS = 'web';
    const onPress = jest.fn();
    await render(
      <Enlace href={DESTINO} onPress={onPress} accessibilityLabel="Canopy">
        <Text>Canopy</Text>
      </Enlace>,
    );

    const enlace = screen.getByRole('link', { name: 'Canopy' });
    expect(enlace).toHaveProp('href', '/tour/aventuras-rincon/canopy-rincon');

    const preventDefault = jest.fn();
    await fireEvent.press(enlace, {
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      preventDefault,
    });
    expect(onPress).toHaveBeenCalledTimes(1);
    // La app navega sola: el navegador no recarga la página.
    expect(preventDefault).toHaveBeenCalledTimes(1);
  });

  it('con Ctrl, Cmd o Mayús deja que el navegador abra otra pestaña y la app no navega', async () => {
    Platform.OS = 'web';
    const onPress = jest.fn();
    await render(
      <Enlace href="/ajustes" onPress={onPress} accessibilityLabel="Ajustes">
        <Text>Ajustes</Text>
      </Enlace>,
    );
    const enlace = screen.getByRole('link', { name: 'Ajustes' });

    for (const tecla of ['ctrlKey', 'metaKey', 'shiftKey']) {
      const preventDefault = jest.fn();
      await fireEvent.press(enlace, { [tecla]: true, preventDefault });
      expect(preventDefault).not.toHaveBeenCalled();
    }
    expect(onPress).not.toHaveBeenCalled();
  });

  it('en iOS y Android no lleva href y navega como antes', async () => {
    for (const os of ['ios', 'android'] as const) {
      Platform.OS = os;
      const onPress = jest.fn();
      const { unmount } = await render(
        <Enlace href="/ajustes" onPress={onPress} accessibilityLabel="Ajustes">
          <Text>Ajustes</Text>
        </Enlace>,
      );
      const enlace = screen.getByRole('link', { name: 'Ajustes' });
      expect(enlace).not.toHaveProp('href');
      await fireEvent.press(enlace);
      expect(onPress).toHaveBeenCalledTimes(1);
      await unmount();
    }
  });

  it('TourCard es un enlace real a su tour en la web', async () => {
    Platform.OS = 'web';
    await render(
      <TourCard tour={canopy} idioma="es" href={DESTINO} onPress={() => {}} />,
    );
    expect(screen.getByRole('link')).toHaveProp(
      'href',
      '/tour/aventuras-rincon/canopy-rincon',
    );
  });
});
