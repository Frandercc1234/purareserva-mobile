import { render, screen, userEvent } from '@testing-library/react-native';
import { cambiarIdioma } from '@/lib/i18n';
import Explorar from '../../app/(tabs)/index';
import { canopy, catamaran } from './fixtures';

import { expectAccesible } from '../ayudas/accesibilidad';
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

const mockPush = jest.fn();
// Las fábricas de jest.mock no pueden usar variables de afuera: se cargan al llamarlas.
const mockFixtures = (): typeof import('./fixtures') => require('./fixtures');
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
}));

const mockRefetch = jest.fn();
const mockToursOk = () => ({
  data: [mockFixtures().canopy, mockFixtures().catamaran],
  isPending: false,
  isError: false,
  fetchStatus: 'idle',
  refetch: mockRefetch,
});
let mockTours: Record<string, unknown> = {};
jest.mock('@/hooks/useTours', () => ({
  useTours: () => mockTours,
  useSalidasProximas: () => ({
    data: [
      { tour_id: 't1', inicia_en: '2037-12-22T14:00:00Z', libres: 5 },
      { tour_id: 't3', inicia_en: '2037-12-23T14:00:00Z', libres: 3 },
    ],
    refetch: mockRefetch,
  }),
}));

jest.useFakeTimers();

describe('Explorar', () => {
  beforeEach(async () => {
    mockPush.mockClear();
    mockRefetch.mockClear();
    mockTours = mockToursOk();
    await cambiarIdioma('es');
  });

  it('con datos en caché y error de recarga se ven los datos, sin ErrorCarga', async () => {
    mockTours = { ...mockToursOk(), isError: true };
    await render(<Explorar />);

    expect(screen.getByText('Canopy en el Rincón')).toBeOnTheScreen();
    expect(screen.queryByText('No pudimos cargar los tours.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  it('con datos en caché y consulta en pausa se ven los datos', async () => {
    mockTours = { ...mockToursOk(), fetchStatus: 'paused' };
    await render(<Explorar />);

    expect(screen.getByText('Canopy en el Rincón')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  it('sin datos y consulta en pausa muestra ErrorCarga y Reintentar llama a refetch', async () => {
    const user = userEvent.setup();
    mockTours = {
      data: undefined,
      isPending: true,
      isError: false,
      fetchStatus: 'paused',
      refetch: mockRefetch,
    };
    await render(<Explorar />);

    expect(screen.getByText('Sin conexión')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Reintentar' }));
    expect(mockRefetch).toHaveBeenCalled();
  });

  it('el buscador no tiene etiqueta visible: solo accessibilityLabel "Buscar tour"', async () => {
    await render(<Explorar />);

    const buscador = screen.getByLabelText('Buscar tour');
    expect(buscador).toBeOnTheScreen();
    expect(screen.queryByText('Buscar tour')).toBeNull();
  });

  it('con 0 filtros activos el botón dice "Filtros"', async () => {
    await render(<Explorar />);

    expect(screen.getByRole('button', { name: 'Filtros' })).toBeOnTheScreen();
    expect(screen.getByText('2 tours')).toBeOnTheScreen();
  });

  it('con filtros activos el botón dice "Filtros (2)" y la lista se filtra', async () => {
    const user = userEvent.setup();
    await render(<Explorar />);

    await user.press(screen.getByRole('button', { name: 'Filtros' }));
    await user.press(
      screen.getByRole('button', { name: 'Precio máximo, Cualquiera' }),
    );
    await user.press(screen.getByRole('radio', { name: 'Hasta US$75' }));
    await user.press(
      screen.getByRole('button', { name: 'Duración, Cualquiera' }),
    );
    await user.press(screen.getByRole('radio', { name: 'De 2 a 4 h' }));
    await user.press(screen.getByRole('button', { name: 'Aplicar filtros' }));

    expect(
      screen.getByRole('button', { name: 'Filtros (2)' }),
    ).toBeOnTheScreen();
    expect(screen.getByText('1 tour')).toBeOnTheScreen();
    expect(screen.getByText('Canopy en el Rincón')).toBeOnTheScreen();
    expect(screen.queryByText('Catamarán al atardecer')).toBeNull();
  });

  it('buscar con texto no cuenta como filtro activo', async () => {
    const user = userEvent.setup();
    await render(<Explorar />);

    await user.type(screen.getByLabelText('Buscar tour'), 'catamaran');

    expect(screen.getByRole('button', { name: 'Filtros' })).toBeOnTheScreen();
    expect(screen.getByText('1 tour')).toBeOnTheScreen();
    expect(screen.getByText('Catamarán al atardecer')).toBeOnTheScreen();
  });

  it('sin resultados muestra el vacío con "Quitar filtros"', async () => {
    const user = userEvent.setup();
    await render(<Explorar />);

    await user.type(screen.getByLabelText('Buscar tour'), 'zzz');

    expect(screen.getByText('No hay tours con esos filtros')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Quitar filtros' }));
    expect(screen.getByText('2 tours')).toBeOnTheScreen();
  });

  it('tocar una tarjeta abre el tour', async () => {
    const user = userEvent.setup();
    await render(<Explorar />);

    await user.press(screen.getByTestId('tour-canopy-rincon'));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/tour/[negocio]/[tour]',
      params: { negocio: 'aventuras-rincon', tour: 'canopy-rincon' },
    });
  });

  it('accesibilidad: la lista y la hoja de filtros no tienen controles sin nombre ni imágenes sin ocultar', async () => {
    const user = userEvent.setup();
    await render(<Explorar />);
    expectAccesible(screen);

    // También con la hoja de filtros abierta (Modal) y un campo desplegado.
    await user.press(screen.getByRole('button', { name: 'Filtros' }));
    await user.press(
      screen.getByRole('button', { name: 'Precio máximo, Cualquiera' }),
    );
    expectAccesible(screen);
  });
});
