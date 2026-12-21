import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import { useInsetSuperior } from '@/hooks/useZonaSegura';
import { t } from '@/lib/i18n';
import { Boton } from './Boton';

/** Pantalla de "no existe" (ruta inexistente, negocio o tour que no está activo). */
export function NoEncontrado() {
  const router = useRouter();
  const top = useInsetSuperior();

  return (
    <View style={{ paddingTop: top }} className="flex-1 bg-hueso">
      <View className="items-start gap-md p-lg">
        <Text className="font-label text-etiqueta text-texto-suave">
          {t('NotFound.codigo')}
        </Text>
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.5}
          className="font-display text-titulo uppercase text-carbon"
        >
          {t('NotFound.titulo')}
        </Text>
        <Text className="font-body text-cuerpo text-texto-suave">
          {t('NotFound.texto')}
        </Text>
        <Boton
          titulo={t('NotFound.irInicio')}
          variante="secundario"
          onPress={() => router.replace('/')}
        />
      </View>
    </View>
  );
}
