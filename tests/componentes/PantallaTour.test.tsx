import { render, screen, userEvent } from '@testing-library/react-native';
import { cambiarIdioma } from '@/lib/i18n';
import PantallaTour from '../../app/tour/[negocio]/[tour]';

import { expectAccesible } from '../ayudas/accesibilidad';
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

const mockRefetch = jest.fn();
let mockSalidas: { id: string; inicia_en: string; libres: number }[] = [];
let mockConsulta: Record<string, unknown> = {};
const mockDatos = () => {
  const { canopy } = require('./fixtures');
  return {
    negocio: {
      id: 'n1',
      slug: 'aventuras-rincon',
      nombre: 'Aventuras Rincón',
      whatsapp: '+506 8888 0000',
      deposito_pct: 30,
      horas_cancelacion: 24,
    },
    tour: canopy,
    salidas: mockSalidas,
  };
};
jest.mock('@/hooks/useTour', () => ({
  useTour: () => mockConsulta,
}));

jest.useFakeTimers();

describe('Pantalla del tour', () => {
  beforeEach(async () => {
    mockPush.mockClear();
    mockRefetch.mockClear();
    mockParams = {};
    mockSalidas = require('./fixtures').salidas;
    mockConsulta = {
      isPending: false,
      isError: false,
      fetchStatus: 'idle',
      data: mockDatos(),
      refetch: mockRefetch,
    };
    await cambiarIdioma('es');
  });

  it('con datos en caché y error de recarga se ven los datos, sin ErrorCarga', async () => {
    mockConsulta = { ...mockConsulta, isError: true };
    await render(<PantallaTour />);

    expect(screen.getByText('Canopy en el Rincón')).toBeOnTheScreen();
    expect(screen.queryByText('No pudimos cargar el tour.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  it('con datos en caché y consulta en pausa se ven los datos', async () => {
    mockConsulta = { ...mockConsulta, fetchStatus: 'paused' };
    await render(<PantallaTour />);

    expect(screen.getByText('Canopy en el Rincón')).toBeOnTheScreen();
  });

  it('sin datos y consulta en pausa muestra ErrorCarga y Reintentar llama a refetch', async () => {
    const user = userEvent.setup();
    mockConsulta = {
      data: undefined,
      isPending: true,
      isError: false,
      fetchStatus: 'paused',
      refetch: mockRefetch,
    };
    await render(<PantallaTour />);

    expect(screen.getByText('Sin conexión')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Reintentar' }));
    expect(mockRefetch).toHaveBeenCalled();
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

  it('el máximo de personas son los cupos libres de la salida, o 50 si no hay salida elegida', async () => {
    const user = userEvent.setup();
    mockSalidas = [
      ...mockSalidas,
      { id: 's5', inicia_en: '2026-12-24T16:30:00Z', libres: 60 },
    ];
    mockConsulta = { ...mockConsulta, data: mockDatos() };
    await render(<PantallaTour />);

    // Sin salida elegida: el tope de reservaSchema.
    expect(screen.getByText('Máximo 50')).toBeOnTheScreen();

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

    // Con más de 50 cupos libres manda el tope de 50.
    await user.press(
      screen.getByRole('radio', { name: /^10:30, 60 cupos libres/ }),
    );
    expect(screen.getByText('Máximo 50')).toBeOnTheScreen();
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

  it('al volver de reservar sin cupo muestra el aviso', async () => {
    mockParams = { aviso: 'SIN_CUPO' };
    await render(<PantallaTour />);

    expect(screen.getByTestId('aviso-reserva')).toHaveTextContent(
      'Ya no quedan suficientes cupos en esta salida',
    );
  });

  it('ignora un aviso desconocido en la ruta', async () => {
    mockParams = { aviso: 'Reserva.titulo' };
    await render(<PantallaTour />);

    expect(screen.queryByTestId('aviso-reserva')).not.toBeOnTheScreen();
  });

  it('ignora una salida del enlace que está agotada', async () => {
    mockParams = { salida: 's3', personas: '2' };
    await render(<PantallaTour />);

    expect(screen.getByRole('button', { name: 'Reservar' })).toBeDisabled();
  });

  describe('parámetros del enlace (deep link)', () => {
    const seleccionada = () =>
      screen.queryAllByRole('radio', { selected: true });

    it('control positivo: una salida válida con cupo se preselecciona', async () => {
      mockParams = { salida: 's2' };
      await render(<PantallaTour />);

      expect(seleccionada()).toHaveLength(1);
      expect(screen.getByRole('button', { name: 'Reservar' })).toBeEnabled();
    });

    it('una salida del enlace que no existe no se preselecciona', async () => {
      mockParams = { salida: 'no-existe', personas: '2' };
      await render(<PantallaTour />);

      expect(screen.getByRole('button', { name: 'Reservar' })).toBeDisabled();
      expect(seleccionada()).toHaveLength(0);
      expect(screen.getByTestId('personas-valor')).toHaveTextContent('2');
    });

    it.each(['abc', 'NaN', '', '0', '-4'])(
      'personas inválidas (%p) se corrigen a 1',
      async (personas) => {
        mockParams = { personas };
        await render(<PantallaTour />);

        expect(screen.getByTestId('personas-valor')).toHaveTextContent('1');
      },
    );

    it('personas mayor que el cupo de la salida se corrige al cupo', async () => {
      mockParams = { salida: 's1', personas: '9' }; // s1 tiene 5 libres
      await render(<PantallaTour />);

      expect(screen.getByTestId('personas-valor')).toHaveTextContent('5');
      expect(screen.getByText('Máximo 5')).toBeOnTheScreen();
    });

    it('personas mayor que 50 sin salida se corrige a 50', async () => {
      mockParams = { personas: '999' };
      await render(<PantallaTour />);

      expect(screen.getByTestId('personas-valor')).toHaveTextContent('50');
    });

    it('salida agotada con personas válidas conserva las personas pero no preselecciona', async () => {
      mockParams = { salida: 's3', personas: '4' };
      await render(<PantallaTour />);

      expect(seleccionada()).toHaveLength(0);
      expect(screen.getByTestId('personas-valor')).toHaveTextContent('4');
    });

    it('un segundo enlace al mismo tour reemplaza lo elegido a mano', async () => {
      const user = userEvent.setup();
      mockParams = { salida: 's1', personas: '2' };
      const { rerender } = await render(<PantallaTour />);
      expect(seleccionada()).toHaveLength(1);

      // El usuario toca "+" y elige otra salida.
      await user.press(screen.getByTestId('personas-mas'));
      await user.press(
        screen.getByRole('radio', { name: '10:30, 10 cupos libres' }),
      );
      expect(screen.getByTestId('personas-valor')).toHaveTextContent('3');

      // Llega otro enlace al mismo tour.
      mockParams = { salida: 's4', personas: '1' };
      await rerender(<PantallaTour />);

      expect(
        screen.getByRole('radio', { name: /^10:30, 1 cupo libre/ }),
      ).toBeSelected();
      expect(seleccionada()).toHaveLength(1);
      expect(screen.getByTestId('personas-valor')).toHaveTextContent('1');
    });

    it('sin cambio de enlace, lo elegido a mano se conserva al re-renderizar', async () => {
      const user = userEvent.setup();
      mockParams = { salida: 's1' };
      const { rerender } = await render(<PantallaTour />);
      await user.press(screen.getByTestId('personas-mas'));
      await rerender(<PantallaTour />);

      expect(screen.getByTestId('personas-valor')).toHaveTextContent('2');
    });
  });

  it('accesibilidad: botones, salidas e imagen del tour con nombre o fuera del lector', async () => {
    const user = userEvent.setup();
    await render(<PantallaTour />);
    expectAccesible(screen);

    await user.press(
      screen.getByRole('radio', { name: '10:30, 10 cupos libres' }),
    );
    expectAccesible(screen);
  });
});
