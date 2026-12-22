import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import * as Notifications from 'expo-notifications';
import * as WebBrowser from 'expo-web-browser';
import { AppState, Platform } from 'react-native';
import { usePagoReserva } from '@/hooks/usePagoReserva';
import { CLAVE_TOKENS, huellaToken } from '@/lib/almacen';
import { cambiarIdioma } from '@/lib/i18n';
import { sinToken } from '@/lib/misReservas';
import {
  CLAVE_NOTIFICACIONES,
  reconciliarRecordatorios,
} from '@/lib/notificaciones';
import { __simulado } from '../simulados/expo-notifications';
import {
  ID_SALIDA,
  reservaMovil,
  responder,
  servidorSimulado,
  SITIO,
  TOKEN,
} from './pago';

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

  it('al guardar el token anota la confirmación pendiente por huella, sin el token', async () => {
    await AsyncStorage.clear();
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
    });
    await waitFor(async () =>
      expect(await AsyncStorage.getItem(CLAVE_NOTIFICACIONES)).not.toBeNull(),
    );
    const guardado = (await AsyncStorage.getItem(CLAVE_NOTIFICACIONES))!;
    expect(JSON.parse(guardado)).toEqual({
      [huellaToken(TOKEN)]: { confirmacionAvisada: false },
    });
    expect(guardado).not.toContain(TOKEN);
  });

  it('429 LIMITE es un error definitivo: fase "error", sin token y sin abrir el pago', async () => {
    await cambiarIdioma('es');
    mockMemoria.clear();
    (WebBrowser.openBrowserAsync as jest.Mock).mockClear();
    const servidor = servidorSimulado();
    servidor.estado.crear = async () => responder(429, { error: 'LIMITE' });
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
      await result.current.pagar(datos);
    });

    expect(result.current.fase).toBe('error');
    expect(result.current.mensajeError).toBe(
      'Hoy se alcanzó el límite de intentos de reserva. No se creó ninguna reserva. Probá de nuevo mañana.',
    );
    expect(mockMemoria.has(CLAVE_TOKENS)).toBe(false);
    expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
    expect(servidor.consultarLlamadas()).toBe(0);
  });

  describe('no pide el permiso de notificaciones con el navegador de pago abierto', () => {
    const pedir = Notifications.requestPermissionsAsync as jest.Mock;
    const confirmada = () => sinToken(reservaMovil('confirmada'));
    let sistemaOriginal: typeof Platform.OS;

    beforeEach(async () => {
      sistemaOriginal = Platform.OS;
      await AsyncStorage.clear();
      mockMemoria.clear();
      __simulado.reiniciar();
      __simulado.fijarPermiso('undetermined', 'granted');
      pedir.mockClear();
      globalThis.fetch = servidorSimulado()
        .fetchMock as unknown as typeof fetch;
      process.env.EXPO_PUBLIC_SITIO_URL = SITIO;
    });
    afterEach(() => {
      Platform.OS = sistemaOriginal;
    });

    async function abrirPago() {
      const cliente = new QueryClient();
      const hook = await renderHook(
        () =>
          usePagoReserva({
            onSalidaNoDisponible: jest.fn(),
            onCampos: jest.fn(),
          }),
        {
          wrapper: ({ children }: { children: ReactNode }) => (
            <QueryClientProvider client={cliente}>
              {children}
            </QueryClientProvider>
          ),
        },
      );
      await act(async () => {
        void hook.result.current.pagar(datos);
      });
      await waitFor(async () =>
        expect(await AsyncStorage.getItem(CLAVE_NOTIFICACIONES)).not.toBeNull(),
      );
      return hook;
    }

    it('iOS: la reconciliación con Checkout abierto no lo pide; al cerrarlo, sí', async () => {
      Platform.OS = 'ios';
      let cerrar: (r: { type: string }) => void = () => undefined;
      (WebBrowser.openBrowserAsync as jest.Mock).mockImplementationOnce(
        () => new Promise((r) => (cerrar = r)),
      );
      await abrirPago();

      await reconciliarRecordatorios([confirmada()]);
      expect(pedir).not.toHaveBeenCalled();
      expect(
        JSON.parse((await AsyncStorage.getItem(CLAVE_NOTIFICACIONES))!),
      ).toEqual({ [huellaToken(TOKEN)]: { confirmacionAvisada: false } });

      await act(async () => cerrar({ type: 'cancel' }));
      await reconciliarRecordatorios([confirmada()]);
      expect(pedir).toHaveBeenCalledTimes(1);
    });

    it('Android: sigue marcado mientras el navegador está abierto y se limpia al desmontar', async () => {
      Platform.OS = 'android';
      (WebBrowser.openBrowserAsync as jest.Mock).mockResolvedValueOnce({
        type: 'opened',
      });
      const { unmount } = await abrirPago();

      await reconciliarRecordatorios([confirmada()]);
      expect(pedir).not.toHaveBeenCalled();

      await unmount();
      await reconciliarRecordatorios([confirmada()]);
      expect(pedir).toHaveBeenCalledTimes(1);
    });

    it('Android: la marca se limpia cuando AppState vuelve a active y entonces se pide el permiso', async () => {
      Platform.OS = 'android';
      // Se reemplaza a mano (no con spyOn): mockRestore borraría la implementación del
      // mock de jest-expo para las pruebas siguientes.
      const original = AppState.addEventListener;
      let oyentes: ((e: string) => void)[] = [];
      AppState.addEventListener = ((_t: string, fn: (e: string) => void) => {
        oyentes.push(fn);
        return {
          remove: () => {
            oyentes = oyentes.filter((o) => o !== fn);
          },
        };
      }) as unknown as typeof AppState.addEventListener;
      const cambiar = async (estado: string) => {
        await act(async () => {
          for (const o of [...oyentes]) o(estado);
        });
      };
      try {
        (WebBrowser.openBrowserAsync as jest.Mock).mockResolvedValueOnce({
          type: 'opened',
        });
        await abrirPago();

        await cambiar('background');
        await reconciliarRecordatorios([confirmada()]);
        expect(pedir).not.toHaveBeenCalled();

        await cambiar('active');
        await reconciliarRecordatorios([confirmada()]);
        expect(pedir).toHaveBeenCalledTimes(1);
      } finally {
        AppState.addEventListener = original;
      }
    });

    it('Android: la marca se limpia si openBrowserAsync rechaza', async () => {
      Platform.OS = 'android';
      (WebBrowser.openBrowserAsync as jest.Mock).mockRejectedValueOnce(
        new Error('No se pudo abrir'),
      );
      await abrirPago();
      await reconciliarRecordatorios([confirmada()]);
      expect(pedir).toHaveBeenCalledTimes(1);
    });
  });
});
