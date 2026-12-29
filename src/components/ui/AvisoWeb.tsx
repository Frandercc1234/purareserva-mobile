import { Platform, Text, View } from 'react-native';
import { t, useIdioma } from '@/lib/i18n';
import { Aviso } from './Aviso';

const README = 'https://github.com/Frandercc1234/purareserva-mobile#readme';

// `href` y `hrefAttrs` son propios de react-native-web y no están en los tipos de React Native.
const ENLACE_README = {
  href: README,
  hrefAttrs: { target: '_blank', rel: 'noopener noreferrer' },
} as object;

/**
 * Aviso fijo de la versión web (sección 9 del plano): lo que falta respecto de la app y el
 * enlace al README. En iOS y Android no dibuja nada.
 */
export function AvisoWeb() {
  const idioma = useIdioma();
  if (Platform.OS !== 'web') return null;

  return (
    <View className="px-md pb-sm pt-sm" testID="aviso-web">
      <Aviso>
        {t('Web.aviso', {}, idioma)}{' '}
        <Text
          accessibilityRole="link"
          accessibilityLabel={t('Web.masInfo', {}, idioma)}
          // En la web react-native-web dibuja un <a> real (Enter lo activa con el teclado).
          // No lleva onPress: el propio enlace abre la pestaña.
          {...ENLACE_README}
          className="font-label text-carbon underline"
        >
          {t('Web.masInfo', {}, idioma)}
        </Text>
      </Aviso>
    </View>
  );
}
