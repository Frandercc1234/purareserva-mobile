import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { type Idioma, t } from '@/lib/i18n';

/** Fila "‹ Volver" de las pantallas sin encabezado nativo (tour y negocio). */
export function FilaVolver({ idioma }: { idioma: Idioma }) {
  const router = useRouter();
  return (
    <View className="min-h-[44px] flex-row items-center px-md">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('Comun.volver', {}, idioma)}
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace('/')
        }
        testID="boton-volver"
        className="min-h-[44px] min-w-[44px] justify-center pr-md active:opacity-80"
      >
        <Text className="font-label text-cuerpo text-carbon">
          {`‹ ${t('Comun.volver', {}, idioma)}`}
        </Text>
      </Pressable>
    </View>
  );
}
