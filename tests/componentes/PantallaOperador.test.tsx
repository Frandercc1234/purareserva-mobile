// Pestaña Operador con los hooks de datos simulados (la capa de datos tiene sus propias
// pruebas). Datos inventados.
import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import { cambiarIdioma } from '@/lib/i18n';
import Operador from '../../app/(tabs)/operador';

import { expectAccesible } from '../ayudas/accesibilidad';
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/hooks/useConexion', () => ({ useConexion: () => true }));

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));

type Consulta = {
  data: unknown;
  isPending: boolean;
  isError: boolean;
  fetchStatus: 'fetching' | 'paused' | 'idle';
  refetch: jest.Mock;
};
const consulta = (data: unknown, extra: Partial<Consulta> = {}): Consulta => ({
  data,
  isPending: data === undefined,
  isError: false,
  fetchStatus: 'idle',
  refetch: jest.fn(async () => undefined),
  ...extra,
});

let mockSesion: Record<string, unknown>;
let mockNegocio: Consulta;
let mockAgenda: Consulta;
jest.mock('@/hooks/useSesionDueno', () => ({
  useSesionDueno: () => mockSesion,
}));
jest.mock('@/hooks/useNegocioPropio', () => ({
  useNegocioPropio: () => mockNegocio,
}));
jest.mock('@/hooks/useAgenda', () => ({ useAgenda: () => mockAgenda }));

const cerrarSesion = jest.fn(async () => undefined);
const iniciarSesion = jest.fn(async () => ({ ok: true as const }));
const conSesion = {
  estado: 'con-sesion',
  usuario: { id: 'u1', email: 'dueno@ejemplo.test' },
  avisoSesion: null,
  iniciarSesion,
  cerrarSesion,
};

// 22 y 23 de diciembre de 2026 en Costa Rica (UTC-6).
const SALIDAS = [
  {
    id: 's1',
    tour_nombre: 'Canopy en el Rincón',
    inicia_en: '2026-12-22T14:00:00Z',
    cupo: 12,
    ocupados: 7,
  },
  {
    id: 's2',
    tour_nombre: 'Aguas termales y barro',
    inicia_en: '2026-12-22T15:00:00Z',
    cupo: 20,
    ocupados: 11,
  },
  {
    id: 's3',
    tour_nombre: 'Canopy en el Rincón',
    inicia_en: '2026-12-23T14:00:00Z',
    cupo: 12,
    ocupados: 12,
  },
];

beforeEach(async () => {
  jest.clearAllMocks();
  mockSesion = conSesion;
  mockNegocio = consulta({
    id: 'n1',
    slug: 'aventuras-rincon',
    nombre: 'Aventuras Rincón',
  });
  mockAgenda = consulta(SALIDAS);
  await cambiarIdioma('es');
});

describe('Operador', () => {
  it('mientras carga la sesión muestra el esqueleto', async () => {
    mockSesion = { ...conSesion, estado: 'cargando', usuario: null };
    await render(<Operador />);
    expect(
      screen.getByRole('progressbar', { name: 'Cargando' }),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('login-operador')).not.toBeOnTheScreen();
  });

  it('sin sesión muestra el login, la explicación y los usuarios de prueba', async () => {
    mockSesion = { ...conSesion, estado: 'sin-sesion', usuario: null };
    await render(<Operador />);
    expect(screen.getByTestId('login-operador')).toBeOnTheScreen();
    expect(screen.getByText(/es para dueños de operadoras/)).toBeOnTheScreen();
    expect(
      screen.getByText('dueno1@test.com · Aventuras Rincón'),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('panel-operador')).not.toBeOnTheScreen();
  });

  it('el login de la pantalla entrega los datos a iniciarSesion del hook', async () => {
    mockSesion = { ...conSesion, estado: 'sin-sesion', usuario: null };
    await render(<Operador />);
    await fireEvent.changeText(
      screen.getByLabelText('Correo electrónico'),
      'dueno1@test.com',
    );
    await fireEvent.changeText(screen.getByLabelText('Contraseña'), 'x');
    await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));
    expect(iniciarSesion).toHaveBeenCalledWith('dueno1@test.com', 'x');
  });

  it('con la sesión vencida avisa en el login', async () => {
    mockSesion = {
      ...conSesion,
      estado: 'sin-sesion',
      usuario: null,
      avisoSesion: 'expirada',
    };
    await render(<Operador />);
    expect(
      screen.getByText('Tu sesión venció. Entrá de nuevo.'),
    ).toBeOnTheScreen();
  });

  it('con sesión muestra el negocio y la agenda agrupada por día', async () => {
    await render(<Operador />);
    expect(
      screen.getByRole('header', { name: 'Aventuras Rincón' }),
    ).toBeOnTheScreen();
    expect(screen.getByText('Próximos 7 días')).toBeOnTheScreen();

    const dias = screen.getAllByTestId('agenda-dia');
    expect(dias).toHaveLength(2);
    expect(
      within(dias[0]).getByText('Martes, 22 de diciembre'),
    ).toBeOnTheScreen();
    expect(within(dias[0]).getByText('7 de 12 ocupados')).toBeOnTheScreen();
    expect(within(dias[0]).getByText('11 de 20 ocupados')).toBeOnTheScreen();
    expect(
      within(dias[1]).getByText('Miércoles, 23 de diciembre'),
    ).toBeOnTheScreen();
    expect(within(dias[1]).getByText('12 de 12 ocupados')).toBeOnTheScreen();
    // Una barra por salida; van fuera del lector (la fila ya dice la ocupación).
    expect(
      within(dias[0]).getAllByTestId('ocupacion-bar', {
        includeHiddenElements: true,
      }),
    ).toHaveLength(2);
  });

  it('es solo lectura: los únicos botones son "Ver reservas" y "Cerrar sesión"', async () => {
    await render(<Operador />);
    const botones = screen
      .getAllByRole('button')
      .map((b) => b.props.accessibilityLabel);
    expect(botones.sort()).toEqual(['Cerrar sesión', 'Ver reservas']);
    expect(screen.queryByLabelText('Correo electrónico')).not.toBeOnTheScreen();
  });

  it('"Ver reservas" navega a las reservas del operador', async () => {
    await render(<Operador />);
    await fireEvent.press(screen.getByRole('button', { name: 'Ver reservas' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/operador/reservas');
  });

  it('"Cerrar sesión" llama a cerrarSesion', async () => {
    await render(<Operador />);
    await fireEvent.press(
      screen.getByRole('button', { name: 'Cerrar sesión' }),
    );
    expect(cerrarSesion).toHaveBeenCalledTimes(1);
  });

  it('sin salidas en 7 días muestra el vacío', async () => {
    mockAgenda = consulta([]);
    await render(<Operador />);
    expect(
      screen.getByText('No tenés salidas en los próximos 7 días'),
    ).toBeOnTheScreen();
  });

  it('una cuenta sin negocio muestra el mensaje y solo Cerrar sesión (no lo crea)', async () => {
    mockNegocio = consulta(null);
    await render(<Operador />);
    expect(
      screen.getByText(
        'Tu cuenta todavía no tiene un negocio. Se crea desde el panel web.',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('header', { name: 'Panel del operador' }),
    ).toBeOnTheScreen();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    await fireEvent.press(
      screen.getByRole('button', { name: 'Cerrar sesión' }),
    );
    expect(cerrarSesion).toHaveBeenCalledTimes(1);
  });

  it('un error de la agenda sin datos muestra Reintentar y vuelve a pedir', async () => {
    mockAgenda = consulta(undefined, { isPending: false, isError: true });
    await render(<Operador />);
    expect(screen.getByText('No pudimos cargar tu agenda.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    expect(mockAgenda.refetch).toHaveBeenCalled();
    expect(mockNegocio.refetch).toHaveBeenCalled();
  });

  it('si falla una recarga conserva los datos viejos y avisa', async () => {
    mockAgenda = consulta(SALIDAS, { isError: true });
    await render(<Operador />);
    expect(screen.getByText('7 de 12 ocupados')).toBeOnTheScreen();
    expect(screen.getByTestId('aviso-no-actualizo')).toBeOnTheScreen();
  });

  it('mientras carga la agenda muestra el esqueleto bajo el título', async () => {
    mockAgenda = consulta(undefined);
    await render(<Operador />);
    expect(
      screen.getByRole('header', { name: 'Aventuras Rincón' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('progressbar', { name: 'Cargando' }),
    ).toBeOnTheScreen();
  });

  it('en inglés usa los textos en inglés', async () => {
    await cambiarIdioma('en');
    await render(<Operador />);
    expect(screen.getByText('Next 7 days')).toBeOnTheScreen();
    expect(screen.getByText('7 of 12 booked')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeOnTheScreen();
  });

  it('el pull-to-refresh recarga negocio y agenda', async () => {
    await render(<Operador />);
    const control = screen.getByTestId('panel-operador').props.refreshControl;
    await act(async () => {
      await control.props.onRefresh();
    });
    expect(mockNegocio.refetch).toHaveBeenCalled();
    expect(mockAgenda.refetch).toHaveBeenCalled();
  });

  it('el pull-to-refresh sin negocio refresca solo el negocio', async () => {
    mockNegocio = consulta(null);
    mockAgenda = consulta(undefined);
    await render(<Operador />);
    const control = screen.getByTestId('panel-operador').props.refreshControl;
    await act(async () => {
      await control.props.onRefresh();
    });
    expect(mockNegocio.refetch).toHaveBeenCalled();
    expect(mockAgenda.refetch).not.toHaveBeenCalled();
  });

  it('el pull-to-refresh sin conexión no espera al refetch pausado', async () => {
    onlineManager.setOnline(false);
    try {
      await render(<Operador />);
      const control = screen.getByTestId('panel-operador').props.refreshControl;
      await act(async () => {
        await control.props.onRefresh();
      });
      expect(mockNegocio.refetch).not.toHaveBeenCalled();
      expect(mockAgenda.refetch).not.toHaveBeenCalled();
    } finally {
      onlineManager.setOnline(true);
    }
  });

  it('con la agenda guardada vacía y la recarga fallida avisa que no se actualizó', async () => {
    mockAgenda = consulta([], { isError: true });
    await render(<Operador />);
    expect(screen.getByTestId('agenda-vacia')).toBeOnTheScreen();
    expect(screen.getByTestId('aviso-no-actualizo')).toBeOnTheScreen();
  });

  it('con la agenda vacía y sin error no muestra el aviso', async () => {
    mockAgenda = consulta([]);
    await render(<Operador />);
    expect(screen.queryByTestId('aviso-no-actualizo')).not.toBeOnTheScreen();
  });

  it('accesibilidad sin sesión: el login con nombre accesible', async () => {
    mockSesion = { ...conSesion, estado: 'sin-sesion', usuario: null };
    await render(<Operador />);

    expectAccesible(screen);
  });

  it('accesibilidad con sesión: agenda, botones y barras de ocupación', async () => {
    mockSesion = conSesion;
    await render(<Operador />);
    await screen.findByTestId('panel-operador');

    expectAccesible(screen);
  });
});
