import { useIsRestoring, useQueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useConexion } from '@/hooks/useConexion';
import { formatearFechaHora } from '@/lib/fechas';
import { t, useIdioma } from '@/lib/i18n';
import { Aviso } from './Aviso';

/** Última vez que se guardaron datos en la caché (0 si no hay). */
function useUltimaActualizacion(): number {
  const cache = useQueryClient().getQueryCache();
  return useSyncExternalStore(
    (cb) => cache.subscribe(cb),
    () => Math.max(0, ...cache.getAll().map((q) => q.state.dataUpdatedAt)),
  );
}

/** Aviso fijo "Sin conexión. Mostrando datos guardados el <fecha>". */
export function BannerSinConexion() {
  const conectado = useConexion();
  const idioma = useIdioma();
  const restaurando = useIsRestoring();
  const ultima = useUltimaActualizacion();
  const { top } = useSafeAreaInsets();

  if (conectado) return null;

  const texto =
    ultima && !restaurando
      ? t('Red.sinConexion', {
          fecha: formatearFechaHora(new Date(ultima), idioma),
        })
      : t('Red.sinConexionCorto');

  return (
    <View
      style={{ paddingTop: top }}
      className="bg-hueso px-md pb-sm"
      testID="zona-banner"
    >
      <Aviso variante="aviso" testID="banner-sin-conexion">
        {texto}
      </Aviso>
    </View>
  );
}
