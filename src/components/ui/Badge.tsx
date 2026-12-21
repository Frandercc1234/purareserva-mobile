import { Text, View } from 'react-native';

export type VarianteBadge =
  'exito' | 'aviso' | 'error' | 'destacado' | 'neutro';

type Props = {
  texto: string;
  variante?: VarianteBadge;
  testID?: string;
};

const contenedor: Record<VarianteBadge, string> = {
  exito: 'bg-exito',
  aviso: 'bg-aviso',
  error: 'bg-error',
  destacado: 'bg-cuero',
  neutro: 'border border-borde bg-transparent',
};

const textoClase: Record<VarianteBadge, string> = {
  exito: 'text-white',
  aviso: 'text-white',
  error: 'text-white',
  destacado: 'text-carbon',
  neutro: 'text-carbon',
};

// El estado se comunica con texto, no solo con color.
export function Badge({ texto, variante = 'neutro', testID }: Props) {
  return (
    <View
      accessible
      accessibilityLabel={texto}
      testID={testID}
      className={`self-start rounded-[14px] px-3 py-1 ${contenedor[variante]}`}
    >
      <Text className={`font-label text-etiqueta ${textoClase[variante]}`}>
        {texto}
      </Text>
    </View>
  );
}
