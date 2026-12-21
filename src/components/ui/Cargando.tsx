import { View } from 'react-native';

type Props = {
  lineas?: number;
  etiqueta?: string;
  testID?: string;
};

const anchos = ['w-full', 'w-3/4', 'w-1/2'] as const;

// Esqueleto estático: sin animación, así respeta "Reducir movimiento".
export function Cargando({ lineas = 3, etiqueta = 'Cargando', testID }: Props) {
  return (
    <View
      accessible
      accessibilityLabel={etiqueta}
      accessibilityRole="progressbar"
      accessibilityState={{ busy: true }}
      testID={testID}
      className="gap-sm p-md"
    >
      {Array.from({ length: lineas }, (_, i) => (
        <View
          key={i}
          className={`h-4 rounded-control bg-borde ${anchos[i % anchos.length]}`}
        />
      ))}
    </View>
  );
}
