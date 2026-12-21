import { StyleSheet, Text, View } from 'react-native';
import { t } from '@/lib/i18n';

export default function Pantalla() {
  return (
    <View style={styles.contenedor}>
      <Text accessibilityRole="header" style={styles.titulo}>
        {t('Tabs.asistente')}
      </Text>
      <Text>Pantalla pendiente de construir.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  titulo: { fontSize: 24, fontWeight: '700', marginBottom: 8 },
});
