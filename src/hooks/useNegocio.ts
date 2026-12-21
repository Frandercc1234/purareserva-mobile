import { useQuery } from '@tanstack/react-query';
import { obtenerSupabase } from '@/lib/supabase';
import type { Database } from '@/types/database';

type Negocio = Pick<
  Database['public']['Tables']['negocios']['Row'],
  | 'id'
  | 'slug'
  | 'nombre'
  | 'descripcion_es'
  | 'descripcion_en'
  | 'whatsapp'
  | 'deposito_pct'
  | 'horas_cancelacion'
  | 'portada_url'
>;
type Tour = Database['public']['Tables']['tours']['Row'];

export type NegocioConTours = { negocio: Negocio; tours: Tour[] };

/** Negocio por slug y sus tours activos. `null` si no existe o no está activo. */
export function useNegocio(slug: string) {
  return useQuery({
    queryKey: ['negocio', slug],
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<NegocioConTours | null> => {
      const supabase = obtenerSupabase();
      const { data: negocio, error } = await supabase
        .from('negocios')
        .select(
          'id, slug, nombre, descripcion_es, descripcion_en, whatsapp, deposito_pct, horas_cancelacion, portada_url',
        )
        .eq('slug', slug)
        .eq('activo', true)
        .maybeSingle();
      if (error) throw error;
      if (!negocio) return null;

      const { data: tours, error: errorTours } = await supabase
        .from('tours')
        .select('*')
        .eq('negocio_id', negocio.id)
        .eq('activo', true)
        .order('creado_en', { ascending: true });
      if (errorTours) throw errorTours;
      return { negocio, tours: tours ?? [] };
    },
  });
}
