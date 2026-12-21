import { useQuery } from '@tanstack/react-query';
import { obtenerSupabase } from '@/lib/supabase';
import type { Database } from '@/types/database';
import type { SalidaDisponible } from '@/types/tour';

type Negocio = Pick<
  Database['public']['Tables']['negocios']['Row'],
  'id' | 'slug' | 'nombre' | 'whatsapp' | 'deposito_pct' | 'horas_cancelacion'
>;
type Tour = Database['public']['Tables']['tours']['Row'];

export type TourConSalidas = {
  negocio: Negocio;
  tour: Tour;
  salidas: SalidaDisponible[];
};

/**
 * Negocio, tour y salidas programadas con más de 1 hora de anticipación (igual que
 * `crear_reserva` y la página del tour de la web), máximo 200. `null` si no existe.
 */
export function useTour(negocioSlug: string, tourSlug: string) {
  return useQuery({
    queryKey: ['tour', negocioSlug, tourSlug],
    staleTime: 60 * 1000,
    queryFn: async (): Promise<TourConSalidas | null> => {
      const supabase = obtenerSupabase();
      const { data: negocio, error } = await supabase
        .from('negocios')
        .select('id, slug, nombre, whatsapp, deposito_pct, horas_cancelacion')
        .eq('slug', negocioSlug)
        .eq('activo', true)
        .maybeSingle();
      if (error) throw error;
      if (!negocio) return null;

      const { data: tour, error: errorTour } = await supabase
        .from('tours')
        .select('*')
        .eq('negocio_id', negocio.id)
        .eq('slug', tourSlug)
        .eq('activo', true)
        .maybeSingle();
      if (errorTour) throw errorTour;
      if (!tour) return null;

      const limite = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      const { data: salidas, error: errorSalidas } = await supabase
        .from('salidas_ocupacion')
        .select('id, inicia_en, cupo, ocupados')
        .eq('tour_id', tour.id)
        .eq('estado', 'programada')
        .gt('inicia_en', limite)
        .order('inicia_en', { ascending: true })
        .limit(200);
      if (errorSalidas) throw errorSalidas;

      return {
        negocio,
        tour,
        salidas: (salidas ?? []).flatMap((s) =>
          s.id && s.inicia_en
            ? [
                {
                  id: s.id,
                  inicia_en: s.inicia_en,
                  libres: (s.cupo ?? 0) - (s.ocupados ?? 0),
                },
              ]
            : [],
        ),
      };
    },
  });
}
