// Hooks de datos del operador y de Explorar con un cliente de Supabase simulado: qué
// columnas y filtros piden. RLS de verdad se prueba en tests/integracion.
import { dehydrate, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { useAgenda } from '@/hooks/useAgenda';
import { useNegocioPropio } from '@/hooks/useNegocioPropio';
import { useReservasOperador } from '@/hooks/useReservasOperador';
import { useSalidasProximas, useTours } from '@/hooks/useTours';
import { opcionesDeshidratar, queryClient } from '@/lib/query';
import { iniciarSesion } from '@/lib/sesion';

jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

const mockUsuario = { id: 'usuario-1', email: 'dueno1@test.com' };
const mockRespuestas: Record<string, unknown> = {};
/** Cada consulta: tabla y lista de llamadas `[método, ...argumentos]`. */
const mockConsultas: { tabla: string; llamadas: unknown[][] }[] = [];

jest.mock('@/lib/supabase', () => ({
  claveSesion: () => 'clave-de-prueba',
  obtenerSupabase: () => ({
    auth: {
      getSession: async () => ({
        data: { session: { user: mockUsuario } },
        error: null,
      }),
      signInWithPassword: async () => ({
        data: { user: mockUsuario },
        error: null,
      }),
    },
    from: (tabla: string) => {
      const llamadas: unknown[][] = [];
      mockConsultas.push({ tabla, llamadas });
      const cadena: unknown = new Proxy(
        {},
        {
          get: (_, metodo: string) =>
            metodo === 'then'
              ? (listo: (r: unknown) => void) =>
                  listo({ data: mockRespuestas[tabla], error: null })
              : (...args: unknown[]) => {
                  llamadas.push([metodo, ...args]);
                  return cadena;
                },
        },
      );
      return cadena;
    },
  }),
}));

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);
const llamadasA = (tabla: string) =>
  mockConsultas.find((c) => c.tabla === tabla)?.llamadas ?? [];

const NEGOCIO = { id: 'negocio-1', slug: 'aventuras-rincon', nombre: 'A' };

beforeEach(() => {
  queryClient.clear();
  mockConsultas.length = 0;
  mockRespuestas.negocios = NEGOCIO;
  mockRespuestas.salidas_ocupacion = [];
  mockRespuestas.reservas = [];
  mockRespuestas.tours = [];
});

// Corta los temporizadores de la caché (7 días): sin esto, Jest no termina.
afterAll(() => queryClient.clear());

// Primero: la sesión es un estado único y las demás pruebas la dejan iniciada.
it('sin sesión no se consulta nada del operador', async () => {
  const { result } = await renderHook(
    () => [useNegocioPropio(), useAgenda(), useReservasOperador()],
    { wrapper },
  );
  await new Promise((r) => setTimeout(r, 20));
  expect(result.current.map((q) => q.fetchStatus)).toEqual([
    'idle',
    'idle',
    'idle',
  ]);
  expect(mockConsultas).toEqual([]);
});

describe('con sesión', () => {
  beforeEach(async () => {
    expect(await iniciarSesion('dueno1@test.com', 'x')).toEqual({ ok: true });
  });

  it('useNegocioPropio busca por owner_id', async () => {
    const { result } = await renderHook(() => useNegocioPropio(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(NEGOCIO));
    expect(llamadasA('negocios')).toContainEqual([
      'eq',
      'owner_id',
      mockUsuario.id,
    ]);
  });

  it('una cuenta sin negocio da null y no consulta agenda ni reservas', async () => {
    mockRespuestas.negocios = null;
    const { result } = await renderHook(
      () => ({
        negocio: useNegocioPropio(),
        agenda: useAgenda(),
        reservas: useReservasOperador(),
      }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.negocio.isSuccess).toBe(true));
    expect(result.current.negocio.data).toBeNull();
    expect(result.current.agenda.fetchStatus).toBe('idle');
    expect(mockConsultas.map((c) => c.tabla)).toEqual(['negocios']);
  });

  it('useAgenda pide las salidas programadas del negocio propio', async () => {
    const fila = {
      id: 's1',
      tour_nombre: 'Canopy',
      inicia_en: '2026-12-23T14:00:00Z',
      cupo: 12,
      ocupados: null,
    };
    mockRespuestas.salidas_ocupacion = [fila];
    const { result } = await renderHook(() => useAgenda(), { wrapper });
    await waitFor(() =>
      expect(result.current.data).toEqual([{ ...fila, ocupados: 0 }]),
    );
    const llamadas = llamadasA('salidas_ocupacion');
    expect(llamadas).toContainEqual(['eq', 'negocio_id', NEGOCIO.id]);
    expect(llamadas).toContainEqual(['eq', 'estado', 'programada']);
    expect(
      queryClient
        .getQueryCache()
        .find({ queryKey: ['agenda', mockUsuario.id, NEGOCIO.id] }),
    ).toBeDefined();
  });

  it('useReservasOperador pide solo lo que se muestra, filtra y no se guarda', async () => {
    mockRespuestas.reservas = [
      {
        id: 'r1',
        nombre: 'Persona Inventada',
        personas: 2,
        estado: 'confirmada',
        deposito_cents: 3900,
        salidas: {
          inicia_en: '2026-12-23T14:00:00Z',
          tours: { nombre_es: 'Canopy' },
        },
      },
    ];
    const { result } = await renderHook(
      () => useReservasOperador('confirmada'),
      { wrapper },
    );
    await waitFor(() =>
      expect(result.current.data).toEqual([
        {
          id: 'r1',
          nombre: 'Persona Inventada',
          personas: 2,
          estado: 'confirmada',
          deposito_cents: 3900,
          inicia_en: '2026-12-23T14:00:00Z',
          tour_nombre: 'Canopy',
        },
      ]),
    );
    expect(llamadasA('reservas')).toEqual([
      [
        'select',
        'id, nombre, personas, estado, deposito_cents, salidas(inicia_en, tours(nombre_es))',
      ],
      ['eq', 'negocio_id', NEGOCIO.id],
      ['eq', 'estado', 'confirmada'],
      ['order', 'creado_en', { ascending: false }],
      ['limit', 100],
    ]);

    const consulta = queryClient.getQueryCache().find({
      queryKey: ['reservas-operador', mockUsuario.id, NEGOCIO.id, 'confirmada'],
    });
    expect(consulta?.meta).toEqual({ persist: false });
    expect(
      JSON.stringify(dehydrate(queryClient, opcionesDeshidratar)),
    ).not.toContain('Persona Inventada');
  });

  it('"todas" no filtra por estado', async () => {
    const { result } = await renderHook(() => useReservasOperador(), {
      wrapper,
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(llamadasA('reservas').filter(([m]) => m === 'eq')).toEqual([
      ['eq', 'negocio_id', NEGOCIO.id],
    ]);
  });

  it('Explorar exige tour y negocio activos aunque haya sesión', async () => {
    const { result } = await renderHook(
      () => [useTours(), useSalidasProximas()],
      { wrapper },
    );
    await waitFor(() =>
      expect(result.current.every((q) => q.isSuccess)).toBe(true),
    );
    const tours = llamadasA('tours');
    expect(tours[0][1]).toContain('negocios!inner(');
    expect(tours).toContainEqual(['eq', 'activo', true]);
    expect(tours).toContainEqual(['eq', 'negocios.activo', true]);

    const salidas = llamadasA('salidas_ocupacion');
    expect(salidas[0][1]).toMatch(/tours!inner\(.*negocios!inner\(/);
    expect(salidas).toContainEqual(['eq', 'estado', 'programada']);
    expect(salidas).toContainEqual(['eq', 'tours.activo', true]);
    expect(salidas).toContainEqual(['eq', 'negocios.activo', true]);
  });
});
