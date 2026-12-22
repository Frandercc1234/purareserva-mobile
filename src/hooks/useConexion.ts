import NetInfo from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

/**
 * `true` si hay conexión. Empieza con el último estado conocido (`onlineManager`, que
 * `query.ts` mantiene al día con NetInfo) y al montarse pregunta a NetInfo, así un botón
 * que necesita red no aparece habilitado un instante sin conexión. Si llega un evento de
 * NetInfo antes que la respuesta de `fetch`, gana el evento (es más nuevo).
 */
export function useConexion(): boolean {
  const [conectado, setConectado] = useState(() => onlineManager.isOnline());

  useEffect(() => {
    let vivo = true;
    let huboEvento = false;
    const quitar = NetInfo.addEventListener((estado) => {
      huboEvento = true;
      setConectado(estado.isConnected !== false);
    });
    NetInfo.fetch()
      .then((estado) => {
        if (vivo && !huboEvento && estado)
          setConectado(estado.isConnected !== false);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
      quitar?.();
    };
  }, []);

  return conectado;
}
