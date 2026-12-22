import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { useSalida } from '@/hooks/useSalida';

// Supabase simulado: se cuenta cuántas veces el hook real llega a la base.
const mockFrom = jest.fn();
const mockEq = jest.fn();
const mockGt = jest.fn();
jest.mock('@/lib/supabase', () => ({
  obtenerSupabase: () => ({ from: mockFrom }),
}));

const SALIDA = '3f2b8c1e-9a4d-4e6b-8f10-2c7d5a9b1e44';

function envoltorio() {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Envoltorio({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={cliente}>{children}</QueryClientProvider>
    );
  };
}

describe('useSalida (hook real)', () => {
  beforeEach(() => {
    mockFrom.mockReset();
    // Cadena que termina sin fila: la salida "no existe".
    const cadena = {
      select: () => cadena,
      eq: mockEq.mockImplementation(() => cadena),
      gt: mockGt.mockImplementation(() => cadena),
      maybeSingle: async () => ({ data: null, error: null }),
    };
    mockFrom.mockReturnValue(cadena);
  });

  it('con habilitada=false no consulta la base', async () => {
    const { result } = await renderHook(() => useSalida(SALIDA, false), {
      wrapper: envoltorio(),
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(mockFrom).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe('idle');
  });

  it('con habilitada=true (por defecto) consulta las salidas', async () => {
    const { result } = await renderHook(() => useSalida(SALIDA), {
      wrapper: envoltorio(),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockFrom).toHaveBeenCalledWith('salidas_ocupacion');
    expect(result.current.data).toBeNull();
    // Con sesión de dueño, RLS también deja ver sus salidas canceladas y pasadas.
    expect(mockEq).toHaveBeenCalledWith('estado', 'programada');
    expect(mockGt).toHaveBeenCalledWith('inicia_en', expect.any(String));
  });
});
