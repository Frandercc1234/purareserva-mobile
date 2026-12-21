import { render, screen, userEvent } from '@testing-library/react-native';
import { cambiarIdioma } from '@/lib/i18n';
import PantallaTour from '../../app/tour/[negocio]/[tour]';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  }),
  useLocalSearchParams: () => ({
    negocio: 'aventuras-rincon',
    tour: 'canopy-rincon',
    ...mockParams,
  }),
}));

jest.mock('@/hooks/useTour', () => {
  const { canopy, salidas } = require('./fixtures');
  return {
    useTour: () => ({
      isPending: false,
      isError: false,
      data: {
        negocio: {
          id: 'n1',
          slug: 'aventuras-rincon',
          nombre: 'Aventuras Rincón',
          whatsapp: '+506 8888 0000',
          deposito_pct: 30,
          horas_cancelacion: 24,
        },
        tour: canopy,
        salidas,
      },
    }),
  };
});

jest.useFakeTimers();

describe('Pantalla del tour', () => {
  beforeEach(async () => {
    mockPush.mockClear();
    mockParams = {};
    await cambiarIdioma('es');
  });

  it('muestra los datos del tour en el bloque oscuro', async () => {
    await render(<PantallaTour />);

    expect(screen.getByText('Canopy en el Rincón')).toBeOnTheScreen();
    expect(screen.getByText('Entrada principal del parque')).toBeOnTheScreen();
    expect(
      screen.getByText('Depósito del 30 % ahora; el resto, en el lugar.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Cancelación con reembolso hasta 24 horas antes de la salida.',
      ),
    ).toBeOnTheScreen();
  });

  it('sin salida elegida, Reservar está deshabilitado', async () => {
    await render(<PantallaTour />);

    expect(screen.getByRole('button', { name: 'Reservar' })).toBeDisabled();
  });

  it('elegir salida habilita Reservar y calcula total y depósito', async () => {
    const user = userEvent.setup();
    await render(<PantallaTour />);

    await user.press(
      screen.getByRole('radio', { name: '10:30, 10 cupos libres' }),
    );
    await user.press(screen.getByTestId('personas-mas'));

    // 2 personas x US$65 = US$130; depósito del 30 % = US$39.
    expect(screen.getByText('US$130')).toBeOnTheScreen();
    expect(screen.getByText('US$39')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Reservar' }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/reservar/[salida]',
      params: { salida: 's2', personas: '2' },
    });
  });

  it('el máximo de personas es el menor entre 10 y los cupos de la salida', async () => {
    const user = userEvent.setup();
    await render(<PantallaTour />);

    await user.press(
      screen.getByRole('radio', { name: '8:00, 5 cupos libres' }),
    );
    expect(screen.getByText('Máximo 5')).toBeOnTheScreen();
    for (let i = 0; i < 8; i++)
      await user.press(screen.getByTestId('personas-mas'));
    expect(screen.getByTestId('personas-valor')).toHaveTextContent('5');
    expect(screen.getByTestId('personas-mas')).toBeDisabled();

    await user.press(
      screen.getByRole('radio', { name: '10:30, 10 cupos libres' }),
    );
    expect(screen.getByText('Máximo 10')).toBeOnTheScreen();
  });

  it('respeta ?salida y ?personas del enlace', async () => {
    mockParams = { salida: 's1', personas: '3' };
    await render(<PantallaTour />);

    expect(
      screen.getByRole('radio', { name: '8:00, 5 cupos libres · Elegida' }),
    ).toBeSelected();
    expect(screen.getByTestId('personas-valor')).toHaveTextContent('3');
    expect(screen.getByText('US$195')).toBeOnTheScreen();
  });

  it('ignora una salida del enlace que está agotada', async () => {
    mockParams = { salida: 's3', personas: '2' };
    await render(<PantallaTour />);

    expect(screen.getByRole('button', { name: 'Reservar' })).toBeDisabled();
  });
});
