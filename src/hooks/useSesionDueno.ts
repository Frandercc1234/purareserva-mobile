import { useSyncExternalStore } from 'react';
import {
  cerrarSesion,
  iniciarSesion,
  leerEstadoSesion,
  suscribirSesion,
} from '@/lib/sesion';

/** Sesión del dueño. El estado es uno solo para toda la app (ver src/lib/sesion.ts). */
export function useSesionDueno() {
  const sesion = useSyncExternalStore(
    suscribirSesion,
    leerEstadoSesion,
    leerEstadoSesion,
  );
  return { ...sesion, iniciarSesion, cerrarSesion };
}
