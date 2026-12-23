import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * `true` si la persona activó "Reducir movimiento" en el sistema. Se actualiza solo si lo
 * cambia con la app abierta. Antes de saberlo (el primer render) se asume que no.
 */
export function useReducirMovimiento(): boolean {
  const [reducir, setReducir] = useState(false);

  useEffect(() => {
    let vivo = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((activo) => {
        if (vivo) setReducir(activo);
      })
      .catch(() => undefined);
    const suscripcion = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReducir,
    );
    return () => {
      vivo = false;
      suscripcion.remove();
    };
  }, []);

  return reducir;
}
