// "Reducir movimiento" y detalles de lectura (paso 15): hoja de filtros sin deslizarse, un
// solo anuncio para "Escribiendo" y una sola unidad por salida en la agenda.
import { act, render, renderHook, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { Escribiendo } from '@/components/asistente/Escribiendo';
import { AgendaDia } from '@/components/operador/AgendaDia';
import { Filtros } from '@/components/tour/Filtros';
import { useReducirMovimiento } from '@/hooks/useReducirMovimiento';
import { FILTROS_VACIOS } from '@/lib/filtros';
import { cambiarIdioma } from '@/lib/i18n';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

type Json = { type: string; props: Record<string, unknown>; children?: Json[] };

function buscar(nodo: Json | Json[] | null, tipo: string): Json | undefined {
  const lista = Array.isArray(nodo) ? nodo : nodo ? [nodo] : [];
  for (const n of lista) {
    if (typeof n !== 'object') continue;
    if (n.type === tipo) return n;
    const dentro = buscar(n.children ?? null, tipo);
    if (dentro) return dentro;
  }
  return undefined;
}

let oyente: ((activo: boolean) => void) | undefined;
const quitar = jest.fn();
let reducir = false;

beforeEach(async () => {
  reducir = false;
  oyente = undefined;
  quitar.mockClear();
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockImplementation(async () => reducir);
  jest
    .spyOn(AccessibilityInfo, 'addEventListener')
    .mockImplementation((evento, cb) => {
      if (evento === 'reduceMotionChanged')
        oyente = cb as (activo: boolean) => void;
      return { remove: quitar };
    });
  await cambiarIdioma('es');
});

afterEach(() => jest.restoreAllMocks());

describe('useReducirMovimiento', () => {
  it('es false por defecto y true si el sistema tiene "Reducir movimiento"', async () => {
    const sin = await renderHook(() => useReducirMovimiento());
    expect(sin.result.current).toBe(false);

    reducir = true;
    const con = await renderHook(() => useReducirMovimiento());
    await act(async () => undefined);
    expect(con.result.current).toBe(true);
  });

  it('sigue los cambios mientras la app está abierta y deja de escuchar al desmontar', async () => {
    const { result, unmount } = await renderHook(() => useReducirMovimiento());
    await act(async () => undefined);
    expect(result.current).toBe(false);

    await act(async () => oyente?.(true));
    expect(result.current).toBe(true);
    await act(async () => oyente?.(false));
    expect(result.current).toBe(false);

    await unmount();
    expect(quitar).toHaveBeenCalledTimes(1);
  });
});

describe('hoja de filtros', () => {
  const props = {
    visible: true,
    valor: FILTROS_VACIOS,
    negocios: [],
    dias: [],
    idioma: 'es' as const,
    onAplicar: jest.fn(),
    onCerrar: jest.fn(),
  };

  it('se desliza con el movimiento normal', async () => {
    await render(<Filtros {...props} />);
    await act(async () => undefined);

    const modal = buscar(screen.toJSON() as Json | Json[] | null, 'Modal');
    expect(modal?.props.animationType).toBe('slide');
  });

  it('con "Reducir movimiento" aparece sin animación', async () => {
    reducir = true;
    await render(<Filtros {...props} />);
    await act(async () => undefined);

    const modal = buscar(screen.toJSON() as Json | Json[] | null, 'Modal');
    expect(modal?.props.animationType).toBe('none');
  });

  it('el texto de cada campo no se lee aparte del botón que ya lo nombra', async () => {
    await render(<Filtros {...props} />);

    expect(
      screen.getByRole('button', { name: 'Negocio, Todos' }),
    ).toBeOnTheScreen();
    // El texto "Negocio" sigue en pantalla pero fuera del lector.
    expect(screen.queryByText('Negocio')).toBeNull();
    expect(
      screen.getByText('Negocio', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
  });
});

describe('Escribiendo', () => {
  it('es una barra de progreso ocupada, sin región viva (la pantalla lo anuncia una vez)', async () => {
    await render(<Escribiendo testID="escribiendo" />);

    const nodo = screen.getByTestId('escribiendo');
    expect(nodo).toHaveAccessibleName('Escribiendo…');
    expect(nodo).not.toHaveProp('accessibilityLiveRegion');
  });
});

describe('AgendaDia', () => {
  it('cada salida se lee como una sola unidad con la ocupación una vez', async () => {
    await render(
      <AgendaDia
        titulo="Martes, 22 de diciembre"
        idioma="es"
        salidas={[
          {
            id: 's1',
            tour_nombre: 'Canopy en el Rincón',
            inicia_en: '2026-12-22T14:00:00Z',
            cupo: 12,
            ocupados: 7,
          },
        ]}
      />,
    );

    const fila = screen.getByTestId('salida-agenda-s1');
    expect(fila).toHaveProp('accessible', true);
    // La barra queda solo como dibujo: fuera del lector en iOS y Android.
    const barra = screen.getByTestId('ocupacion-bar', {
      includeHiddenElements: true,
    });
    expect(barra).toHaveProp('accessibilityElementsHidden', true);
    expect(barra).toHaveProp(
      'importantForAccessibility',
      'no-hide-descendants',
    );
    expect(barra).toHaveProp('aria-hidden', true);
    expect(screen.queryByTestId('ocupacion-bar')).toBeNull();
    expect(fila).toHaveAccessibleName(
      '8:00, Canopy en el Rincón, 7 de 12 ocupados',
    );
  });
});
