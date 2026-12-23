// Reservas del operador con el hook simulado. Datos inventados.
import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import { cambiarIdioma } from '@/lib/i18n';
import ReservasOperador from '../../app/operador/reservas';

import { expectAccesible } from '../ayudas/accesibilidad';
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/hooks/useConexion', () => ({ useConexion: () => true }));
jest.mock('react-native/Libraries/Lists/FlatList', () =>
  require('../simulados/lista-sin-temporizadores'),
);

const mockPantalla = jest.fn((_props: unknown) => null);
const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  canGoBack: () => true,
};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  Stack: { Screen: (props: unknown) => mockPantalla(props) },
  Redirect: ({ href }: { href: string }) => {
    const { Text } = require('react-native');
    return <Text testID="redirect">{href}</Text>;
  },
}));

let mockSesion: { estado: string };
let mockConsulta: Record<string, unknown>;
const mockUseReservas = jest.fn((_estado?: string) => mockConsulta);
jest.mock('@/hooks/useSesionDueno', () => ({
  useSesionDueno: () => mockSesion,
}));
jest.mock('@/hooks/useReservasOperador', () => ({
  useReservasOperador: (estado?: string) => mockUseReservas(estado),
}));

let mockNegocio: Record<string, unknown>;
jest.mock('@/hooks/useNegocioPropio', () => ({
  useNegocioPropio: () => mockNegocio,
}));

const consulta = (data: unknown, extra = {}) => ({
  data,
  isPending: data === undefined,
  isError: false,
  fetchStatus: 'idle',
  refetch: jest.fn(async () => undefined),
  ...extra,
});

// El dato trae campos de más a propósito: la pantalla no debe mostrarlos jamás.
const RESERVAS = [
  {
    id: 'r1',
    nombre: 'Laura Jiménez',
    personas: 2,
    estado: 'confirmada',
    deposito_cents: 3900,
    inicia_en: '2026-12-23T14:00:00Z',
    tour_nombre: 'Canopy en el Rincón',
    email: 'laura@cliente-inventado.test',
    telefono: '+506 7000 1111',
  },
  {
    id: 'r2',
    nombre: 'Marco Soto',
    personas: 1,
    estado: 'pendiente_pago',
    deposito_cents: 1950,
    inicia_en: '2026-12-24T14:00:00Z',
    tour_nombre: 'Aguas termales y barro',
    email: 'marco@cliente-inventado.test',
    telefono: '+506 7000 2222',
  },
];

beforeEach(async () => {
  jest.clearAllMocks();
  mockSesion = { estado: 'con-sesion' };
  mockConsulta = consulta(RESERVAS);
  mockNegocio = consulta({ id: 'n1', slug: 'aventuras', nombre: 'Aventuras' });
  onlineManager.setOnline(true);
  await cambiarIdioma('es');
});

afterEach(() => onlineManager.setOnline(true));

describe('Reservas del operador', () => {
  it('lista las reservas con estado en texto, personas y depósito', async () => {
    await render(<ReservasOperador />);
    const fila = screen.getByTestId('reserva-operador-r1');
    expect(within(fila).getByText('Confirmada')).toBeOnTheScreen();
    expect(within(fila).getByText('Laura Jiménez')).toBeOnTheScreen();
    expect(within(fila).getByText('Canopy en el Rincón')).toBeOnTheScreen();
    expect(
      within(fila).getByText('2 personas · Depósito US$39'),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('reserva-operador-r2')).getByText(
        'Pendiente de pago',
      ),
    ).toBeOnTheScreen();
  });

  it('no muestra correo ni teléfono aunque el dato exista', async () => {
    await render(<ReservasOperador />);
    expect(screen.queryByText(/cliente-inventado\.test/)).not.toBeOnTheScreen();
    expect(screen.queryByText(/\+506 7000/)).not.toBeOnTheScreen();
    expect(
      screen.getByTestId('reserva-operador-r1').props.accessibilityLabel,
    ).not.toMatch(/@|7000/);
  });

  it('empieza con "Todas" y el filtro cambia el estado que pide el hook', async () => {
    await render(<ReservasOperador />);
    expect(mockUseReservas).toHaveBeenLastCalledWith('todas');
    expect(screen.getByRole('radio', { name: 'Todas' })).toBeSelected();

    await fireEvent.press(screen.getByRole('radio', { name: 'Confirmadas' }));
    expect(mockUseReservas).toHaveBeenLastCalledWith('confirmada');
    expect(screen.getByRole('radio', { name: 'Confirmadas' })).toBeSelected();
    expect(screen.getByRole('radio', { name: 'Todas' })).not.toBeSelected();

    await fireEvent.press(screen.getByRole('radio', { name: 'Pendientes' }));
    expect(mockUseReservas).toHaveBeenLastCalledWith('pendiente_pago');
  });

  it('oculta el encabezado nativo (la pantalla trae su propio Volver)', async () => {
    await render(<ReservasOperador />);
    expect(mockPantalla).toHaveBeenCalledWith(
      expect.objectContaining({ options: { headerShown: false } }),
    );
  });

  it('ofrece los seis filtros', async () => {
    await render(<ReservasOperador />);
    const nombres = screen
      .getAllByRole('radio')
      .map((r) => r.props.accessibilityLabel);
    expect(nombres).toEqual([
      'Todas',
      'Confirmadas',
      'Pendientes',
      'Canceladas',
      'Reembolsadas',
      'Expiradas',
    ]);
  });

  it('sin reservas con ese estado muestra el vacío', async () => {
    mockConsulta = consulta([]);
    await render(<ReservasOperador />);
    expect(
      screen.getByText('No hay reservas con ese estado'),
    ).toBeOnTheScreen();
  });

  it('con error y sin datos muestra Reintentar y vuelve a pedir', async () => {
    mockConsulta = consulta(undefined, { isPending: false, isError: true });
    await render(<ReservasOperador />);
    expect(
      screen.getByText('No pudimos cargar las reservas.'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    expect(mockConsulta.refetch).toHaveBeenCalled();
  });

  it('mientras carga de verdad (negocio cargando) muestra el esqueleto', async () => {
    mockNegocio = consulta(undefined, { fetchStatus: 'fetching' });
    mockConsulta = consulta(undefined); // deshabilitada hasta tener negocio
    await render(<ReservasOperador />);
    expect(
      screen.getByRole('progressbar', { name: 'Cargando' }),
    ).toBeOnTheScreen();
  });

  it('con negocio y reservas cargando muestra el esqueleto', async () => {
    mockConsulta = consulta(undefined, { fetchStatus: 'fetching' });
    await render(<ReservasOperador />);
    expect(
      screen.getByRole('progressbar', { name: 'Cargando' }),
    ).toBeOnTheScreen();
  });

  it('una cuenta sin negocio muestra el mensaje, no el esqueleto', async () => {
    mockNegocio = consulta(null);
    mockConsulta = consulta(undefined); // deshabilitada
    await render(<ReservasOperador />);
    expect(screen.getByTestId('sin-negocio')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Tu cuenta todavía no tiene un negocio. Se crea desde el panel web.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('progressbar')).not.toBeOnTheScreen();
  });

  it('si falla la consulta del negocio muestra el error con Reintentar', async () => {
    mockNegocio = consulta(undefined, { isPending: false, isError: true });
    mockConsulta = consulta(undefined);
    await render(<ReservasOperador />);
    expect(screen.queryByRole('progressbar')).not.toBeOnTheScreen();
    expect(screen.getByText('No pudimos cargar tu agenda.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    expect(mockNegocio.refetch).toHaveBeenCalled();
    expect(mockConsulta.refetch).not.toHaveBeenCalled();
  });

  it('con la consulta del negocio en pausa y sin datos muestra sin conexión', async () => {
    mockNegocio = consulta(undefined, { fetchStatus: 'paused' });
    mockConsulta = consulta(undefined);
    await render(<ReservasOperador />);
    expect(screen.queryByRole('progressbar')).not.toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Reintentar' }),
    ).toBeOnTheScreen();
  });

  it('el pull-to-refresh recarga', async () => {
    await render(<ReservasOperador />);
    const control = screen.getByTestId('lista-reservas-operador').props
      .refreshControl;
    await act(async () => {
      await control.props.onRefresh();
    });
    expect(mockConsulta.refetch).toHaveBeenCalled();
  });

  it('el pull-to-refresh sin negocio refresca solo el negocio', async () => {
    mockNegocio = consulta(null);
    mockConsulta = consulta(undefined);
    await render(<ReservasOperador />);
    const control = screen.getByTestId('lista-reservas-operador').props
      .refreshControl;
    await act(async () => {
      await control.props.onRefresh();
    });
    expect(mockNegocio.refetch).toHaveBeenCalled();
    expect(mockConsulta.refetch).not.toHaveBeenCalled();
  });

  it('el pull-to-refresh sin conexión termina sin esperar al refetch', async () => {
    onlineManager.setOnline(false);
    await render(<ReservasOperador />);
    const control = screen.getByTestId('lista-reservas-operador').props
      .refreshControl;
    await act(async () => {
      await control.props.onRefresh();
    });
    expect(mockConsulta.refetch).not.toHaveBeenCalled();
    expect(mockNegocio.refetch).not.toHaveBeenCalled();
    expect(
      screen.getByTestId('lista-reservas-operador').props.refreshControl.props
        .refreshing,
    ).toBe(false);
  });

  it('si falla una recarga conserva las reservas y avisa que no se actualizó', async () => {
    mockConsulta = consulta(RESERVAS, { isError: true });
    await render(<ReservasOperador />);
    expect(screen.getByTestId('reserva-operador-r1')).toBeOnTheScreen();
    expect(screen.getByTestId('aviso-no-actualizo')).toBeOnTheScreen();
  });

  it('sin error no muestra el aviso de no actualizado', async () => {
    await render(<ReservasOperador />);
    expect(screen.queryByTestId('aviso-no-actualizo')).not.toBeOnTheScreen();
  });

  it('tiene botón Volver y es solo lectura (sin botones de escritura)', async () => {
    await render(<ReservasOperador />);
    const botones = screen
      .getAllByRole('button')
      .map((b) => b.props.accessibilityLabel);
    expect(botones).toEqual(['Volver']);
  });

  it('sin sesión redirige a la pestaña Operador y no pide reservas', async () => {
    mockSesion = { estado: 'sin-sesion' };
    await render(<ReservasOperador />);
    expect(screen.getByTestId('redirect')).toHaveTextContent('/operador');
    expect(mockUseReservas).not.toHaveBeenCalled();
  });

  it('mientras carga la sesión no pide reservas ni redirige', async () => {
    mockSesion = { estado: 'cargando' };
    await render(<ReservasOperador />);
    expect(screen.queryByTestId('redirect')).not.toBeOnTheScreen();
    expect(mockUseReservas).not.toHaveBeenCalled();
  });

  it('en inglés usa los textos en inglés', async () => {
    await cambiarIdioma('en');
    await render(<ReservasOperador />);
    expect(screen.getByRole('radio', { name: 'Confirmed' })).toBeOnTheScreen();
    expect(screen.getByText('2 people · Deposit $39')).toBeOnTheScreen();
  });

  it('accesibilidad: filtros por estado y filas con nombre accesible', async () => {
    await render(<ReservasOperador />);

    expectAccesible(screen);
  });
});
