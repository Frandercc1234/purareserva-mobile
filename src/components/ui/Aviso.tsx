import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { rolAlertaSiNoSeAnuncia } from '@/lib/anuncios';

export type VarianteAviso = 'info' | 'aviso' | 'error' | 'exito';

type Props = {
  titulo?: string;
  children: ReactNode;
  variante?: VarianteAviso;
  testID?: string;
  /** Quien lo muestra ya lo anuncia con `anunciar`: en la web se evita el doble anuncio. */
  anunciado?: boolean;
};

const barra: Record<VarianteAviso, string> = {
  info: 'border-l-carbon',
  aviso: 'border-l-aviso',
  error: 'border-l-error',
  exito: 'border-l-exito',
};

export function Aviso({
  titulo,
  children,
  variante = 'info',
  testID,
  anunciado = false,
}: Props) {
  const urgente = variante === 'error' || variante === 'aviso';

  return (
    <View
      accessibilityRole={
        urgente ? (anunciado ? rolAlertaSiNoSeAnuncia() : 'alert') : undefined
      }
      accessible
      testID={testID}
      className={`gap-1 rounded-tarjeta border border-borde border-l-4 bg-superficie p-md ${barra[variante]}`}
    >
      {titulo ? (
        <Text className="font-label text-etiqueta text-carbon">{titulo}</Text>
      ) : null}
      <Text className="font-body text-cuerpo text-carbon">{children}</Text>
    </View>
  );
}
