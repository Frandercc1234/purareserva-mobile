import { render, screen, userEvent } from '@testing-library/react-native';
import { cambiarIdioma } from '@/lib/i18n';
import { expectAccesible } from '../ayudas/accesibilidad';
import PantallaNegocio from '../../app/negocio/[negocio]';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  }),
  useLocalSearchParams: () => ({ negocio: 'aventuras-rincon' }),
}));

const mockRefetch = jest.fn();
let mockConsulta: Record<string, unknown> = {};
jest.mock('@/hooks/useNegocio', () => ({
  useNegocio: () => mockConsulta,
}));

const datos = () => {
  const { canopy } = require('./fixtures');
  return {
    negocio: {
      id: 'n1',
      slug: 'aventuras-rincon',
      nombre: 'Aventuras Rincón',
      descripcion_es: 'Aventuras en el bosque.',
      descripcion_en: 'Rainforest adventures.',
      whatsapp: null,
      deposito_pct: 30,
      horas_cancelacion: 24,
      portada_url: null,
    },
    tours: [canopy],
  };
};

jest.useFakeTimers();

describe('Pantalla del negocio', () => {
  beforeEach(async () => {
    mockRefetch.mockClear();
    mockConsulta = {
      data: datos(),
      isPending: false,
      isError: false,
      fetchStatus: 'idle',
      refetch: mockRefetch,
    };
    await cambiarIdioma('es');
  });

  it('con datos en caché y error de recarga se ven los datos, sin ErrorCarga', async () => {
    mockConsulta = { ...mockConsulta, isError: true };
    await render(<PantallaNegocio />);

    expect(
      screen.getByRole('header', { name: 'Aventuras Rincón' }),
    ).toBeOnTheScreen();
    expect(screen.queryByText('No pudimos cargar el negocio.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  it('con datos en caché y consulta en pausa se ven los datos', async () => {
    mockConsulta = { ...mockConsulta, fetchStatus: 'paused' };
    await render(<PantallaNegocio />);

    expect(
      screen.getByRole('header', { name: 'Aventuras Rincón' }),
    ).toBeOnTheScreen();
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
    await render(<PantallaNegocio />);

    expect(screen.getByText('Sin conexión')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Reintentar' }));
    expect(mockRefetch).toHaveBeenCalled();
  });

  it('accesibilidad: botones con etiqueta e imágenes ocultas al lector', async () => {
    await render(<PantallaNegocio />);

    expectAccesible(screen);
  });
});
