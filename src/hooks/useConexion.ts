import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';

/** `true` si hay conexión. Se asume que sí hasta que NetInfo diga lo contrario. */
export function useConexion(): boolean {
  const [conectado, setConectado] = useState(true);

  useEffect(
    () =>
      NetInfo.addEventListener((estado) => {
        setConectado(estado.isConnected !== false);
      }),
    [],
  );

  return conectado;
}
