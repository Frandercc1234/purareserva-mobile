// Estado real del recordatorio de una reserva, para el detalle (paso 11).
// Se vuelve a calcular cuando cambia `pr.notificaciones` (se programó o se canceló algo) y
// al volver a la app (el usuario pudo haber cambiado el permiso en Ajustes del sistema).
//
// Si la reserva no está confirmada (o es la versión web) la respuesta se sabe sin esperar:
// se devuelve en el mismo render, sin efecto ni actualización asíncrona de estado.
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import type { ReservaGuardada } from '@/lib/misReservas';
import {
  alCambiarNotificaciones,
  type EstadoRecordatorio,
  estadoRecordatorio,
} from '@/lib/notificaciones';

type Calculado = { clave: string; estado: EstadoRecordatorio };

/** null mientras se calcula. */
export function useEstadoRecordatorio(
  reserva: Pick<ReservaGuardada, 'huella' | 'estado' | 'inicia_en'>,
): EstadoRecordatorio | null {
  const { huella, estado, inicia_en } = reserva;
  const inmediato: EstadoRecordatorio | null =
    estado !== 'confirmada'
      ? { tipo: 'noAplica' }
      : Platform.OS === 'web'
        ? { tipo: 'web' }
        : null;
  const asincrono = inmediato === null;
  const clave = `${huella}|${estado}|${inicia_en}`;
  const [calculado, setCalculado] = useState<Calculado | null>(null);

  useEffect(() => {
    if (!asincrono) return;
    let vivo = true;
    const calcular = () => {
      void estadoRecordatorio({ huella, estado, inicia_en }).then((e) => {
        if (!vivo) return;
        // Si no cambió, se devuelve el mismo objeto: React no vuelve a renderizar.
        setCalculado((previo) =>
          previo?.clave === clave &&
          JSON.stringify(previo.estado) === JSON.stringify(e)
            ? previo
            : { clave, estado: e },
        );
      });
    };
    calcular();
    const quitar = alCambiarNotificaciones(calcular);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') calcular();
    });
    return () => {
      vivo = false;
      quitar();
      sub.remove();
    };
  }, [asincrono, clave, huella, estado, inicia_en]);

  if (inmediato) return inmediato;
  // Un resultado de otra reserva (o de otro estado) no se muestra.
  return calculado?.clave === clave ? calculado.estado : null;
}
