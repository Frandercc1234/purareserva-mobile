export type EstadoCarga = 'cargando' | 'error' | 'sinConexion' | 'datos';

type ConsultaMinima = {
  data: unknown;
  isPending: boolean;
  isError: boolean;
  fetchStatus?: 'fetching' | 'paused' | 'idle';
};

/**
 * Qué mostrar según la consulta. Si hay datos (aunque sean de la caché), siempre
 * 'datos': un error de recarga no los tapa. Sin datos, una consulta en pausa
 * (sin conexión) es 'sinConexion' y no un esqueleto sin fin.
 */
export function estadoCarga(consulta: ConsultaMinima): EstadoCarga {
  if (consulta.data !== undefined) return 'datos';
  if (consulta.isPending && consulta.fetchStatus === 'paused')
    return 'sinConexion';
  if (consulta.isError) return 'error';
  if (consulta.isPending) return 'cargando';
  return 'datos';
}
