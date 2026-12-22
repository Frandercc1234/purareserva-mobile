import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import * as WebBrowser from 'expo-web-browser';
import { usePagoReserva } from '@/hooks/usePagoReserva';
import { ID_SALIDA, servidorSimulado, SITIO } from './pago';

const mockMemoria = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockMemoria.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => {
    mockMemoria.set(k, v);
  }),
}));
jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(() => new Promise(() => {})),
}));
jest.mock('@/hooks/useMisReservas', () => ({
  precargarMisReservas: jest.fn(async () => undefined),
}));

const datos = {
  salida_id: ID_SALIDA,
  nombre: 'Laura Jiménez',
  email: 'laura@example.com',
  telefono: '+1 555 123 4567',
  personas: 2,
  idioma: 'es' as const,
};

describe('usePagoReserva', () => {
  it('varias llamadas a pagar en el mismo instante crean una sola reserva', async () => {
    const servidor = servidorSimulado();
    globalThis.fetch = servidor.fetchMock as unknown as typeof fetch;
    process.env.EXPO_PUBLIC_SITIO_URL = SITIO;

    const cliente = new QueryClient();
    const { result } = await renderHook(
      () =>
        usePagoReserva({
          onSalidaNoDisponible: jest.fn(),
          onCampos: jest.fn(),
        }),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <QueryClientProvider client={cliente}>{children}</QueryClientProvider>
        ),
      },
    );
    await act(async () => {
      void result.current.pagar(datos);
      void result.current.pagar(datos);
      void result.current.pagar(datos);
    });

    expect(servidor.crearLlamadas()).toBe(1);
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledTimes(1);
    expect(result.current.fase).toBe('pagando');
  });
});
