import NetInfo from '@react-native-community/netinfo';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, renderHook, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { BannerSinConexion } from '@/components/ui';
import { useInsetSuperior } from '@/hooks/useZonaSegura';
import { cambiarIdioma } from '@/lib/i18n';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

const mockNetInfo = NetInfo as unknown as {
  addEventListener: jest.Mock;
};

/** Simula que NetInfo informa el estado de la conexión apenas se suscriben. */
function conConexion(conectado: boolean) {
  mockNetInfo.addEventListener.mockImplementation(
    (cb: (estado: { isConnected: boolean }) => void) => {
      cb({ isConnected: conectado });
      return () => {};
    },
  );
}

function Proveedores({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={new QueryClient()}>
      {children}
    </QueryClientProvider>
  );
}

beforeEach(async () => {
  await cambiarIdioma('es');
});

describe('BannerSinConexion', () => {
  it('no se muestra con conexión', async () => {
    conConexion(true);
    await render(<BannerSinConexion />, { wrapper: Proveedores });

    expect(screen.queryByTestId('banner-sin-conexion')).toBeNull();
  });

  it('sin conexión suma él la zona segura de arriba y deja 16 px a los lados y 8 abajo', async () => {
    conConexion(false);
    await render(<BannerSinConexion />, { wrapper: Proveedores });

    expect(screen.getByTestId('banner-sin-conexion')).toBeOnTheScreen();
    const zona = screen.getByTestId('zona-banner');
    expect(zona).toHaveStyle({ paddingTop: 47 });
    // 16 px a los lados (px-md) y 8 px abajo (pb-sm), con los tokens de tailwind.config.js.
    expect(zona).toHaveProp('className', expect.stringContaining('px-md'));
    expect(zona).toHaveProp('className', expect.stringContaining('pb-sm'));
  });
});

describe('useInsetSuperior (la zona segura de arriba se suma una sola vez)', () => {
  it('con conexión la pantalla suma la zona segura', async () => {
    conConexion(true);
    const { result } = await renderHook(() => useInsetSuperior());

    expect(result.current).toBe(47);
  });

  it('sin conexión la pantalla no la repite: ya la sumó el banner', async () => {
    conConexion(false);
    const { result } = await renderHook(() => useInsetSuperior());

    expect(result.current).toBe(0);
  });
});
