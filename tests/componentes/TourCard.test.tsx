import { render, screen, userEvent } from '@testing-library/react-native';
import { TourCard } from '@/components/tour/TourCard';
import { canopy, catamaran } from './fixtures';

jest.useFakeTimers();

describe('TourCard', () => {
  it('se lee como una sola unidad: tour, negocio, precio y duración', async () => {
    await render(
      <TourCard tour={canopy} idioma="es" href="/" onPress={() => {}} />,
    );

    expect(
      screen.getByRole('link', {
        name: 'Canopy en el Rincón, Aventuras Rincón, US$65 por persona, 2 h 30 min',
      }),
    ).toBeOnTheScreen();
  });

  it('usa el nombre y el precio en inglés', async () => {
    await render(
      <TourCard tour={catamaran} idioma="en" href="/" onPress={() => {}} />,
    );

    expect(
      screen.getByRole('link', {
        name: 'Sunset catamaran, Mar y Sol Tamarindo, $85 per person, 3 h',
      }),
    ).toBeOnTheScreen();
  });

  it('muestra nombre, negocio, precio y duración', async () => {
    await render(
      <TourCard tour={canopy} idioma="es" href="/" onPress={() => {}} />,
    );

    expect(screen.getByText('Canopy en el Rincón')).toBeOnTheScreen();
    expect(screen.getByText('Aventuras Rincón')).toBeOnTheScreen();
    expect(screen.getByText(/US\$65/)).toBeOnTheScreen();
    expect(screen.getByText(/2 h 30 min/)).toBeOnTheScreen();
  });

  it('llama a onPress al tocarla', async () => {
    const onPress = jest.fn();
    const user = userEvent.setup();
    await render(
      <TourCard tour={canopy} idioma="es" href="/" onPress={onPress} />,
    );

    await user.press(screen.getByRole('link'));

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
