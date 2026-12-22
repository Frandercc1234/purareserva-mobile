import type { SalidaDisponible, TourLista } from '@/types/tour';

const base = {
  activo: true,
  creado_en: '2026-12-01T00:00:00Z',
  cupo_default: 10,
  descripcion_en: 'Zip line through the rainforest.',
  descripcion_es: 'Tirolesa entre el bosque tropical.',
  imagen_url: '/tours/canopy.jpg',
  punto_encuentro: 'Entrada principal del parque',
  punto_encuentro_en: 'Main park entrance',
};

export const canopy: TourLista = {
  ...base,
  id: 't1',
  negocio_id: 'n1',
  slug: 'canopy-rincon',
  nombre_es: 'Canopy en el Rincón',
  nombre_en: 'Rincón Canopy',
  precio_cents: 6500,
  duracion_min: 150,
  negocios: { id: 'n1', slug: 'aventuras-rincon', nombre: 'Aventuras Rincón' },
};

export const catamaran: TourLista = {
  ...base,
  id: 't3',
  negocio_id: 'n2',
  slug: 'catamaran-atardecer',
  nombre_es: 'Catamarán al atardecer',
  nombre_en: 'Sunset catamaran',
  precio_cents: 8500,
  duracion_min: 180,
  imagen_url: null,
  negocios: { id: 'n2', slug: 'mar-y-sol', nombre: 'Mar y Sol Tamarindo' },
};

// 08:00 y 10:30 del 22 de diciembre de 2026 en Costa Rica (UTC-6).
export const salidas: SalidaDisponible[] = [
  { id: 's1', inicia_en: '2037-12-22T14:00:00Z', libres: 5 },
  { id: 's2', inicia_en: '2037-12-22T16:30:00Z', libres: 10 },
  { id: 's3', inicia_en: '2037-12-22T19:00:00Z', libres: 0 },
  { id: 's4', inicia_en: '2037-12-23T16:30:00Z', libres: 1 },
];
