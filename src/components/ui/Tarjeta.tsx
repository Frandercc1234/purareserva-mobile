import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

type Props = {
  children: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
};

// Única sombra de DESIGN.md: una línea inferior casi invisible.
const linea = { boxShadow: '0 1px 0 rgba(27, 20, 16, 0.08)' } as const;
const clases = 'rounded-tarjeta border border-borde bg-superficie p-md';

export function Tarjeta({
  children,
  onPress,
  accessibilityLabel,
  testID,
}: Props) {
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        style={linea}
        testID={testID}
        className={`${clases} active:opacity-80`}
      >
        {children}
      </Pressable>
    );
  }
  return (
    <View
      accessible={accessibilityLabel ? true : undefined}
      accessibilityLabel={accessibilityLabel}
      style={linea}
      testID={testID}
      className={clases}
    >
      {children}
    </View>
  );
}
