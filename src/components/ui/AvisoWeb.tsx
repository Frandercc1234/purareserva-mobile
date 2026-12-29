import { Platform, Text, View } from 'react-native';
import { t, useIdioma } from '@/lib/i18n';

const README = 'https://github.com/Frandercc1234/purareserva-mobile#readme';

// `href` y `hrefAttrs` son propios de react-native-web y no están en los tipos de React Native.
const ENLACE_README = {
  href: README,
  hrefAttrs: { target: '_blank', rel: 'noopener noreferrer' },
} as object;

/**
 * Franja fija de la versión web (sección 9 del plano): una o dos líneas con lo que falta
 * respecto de la app y un enlace al README, donde está la explicación larga. En iOS y
 * Android no dibuja nada.
 *
 * El enlace va en línea al final del texto, para no sumar una tercera línea. Su relleno
 * vertical le da una zona táctil de al menos 44 px de alto sin agrandar la franja.
 */
export function AvisoWeb() {
  const idioma = useIdioma();
  if (Platform.OS !== 'web') return null;

  return (
    <View
      accessible={false}
      testID="aviso-web"
      className="border-b border-borde bg-superficie px-md py-sm"
    >
      <Text className="font-body text-etiqueta text-carbon">
        {t('Web.aviso', {}, idioma)}{' '}
        <Text
          accessibilityRole="link"
          accessibilityLabel={t('Web.masInfo', {}, idioma)}
          // Un <a> real: Enter lo activa. Sin onPress: el propio enlace abre la pestaña.
          {...ENLACE_README}
          style={{ paddingVertical: 14, paddingHorizontal: 8 }}
          className="font-label text-carbon underline"
        >
          {t('Web.masInfo', {}, idioma)}
        </Text>
      </Text>
    </View>
  );
}
