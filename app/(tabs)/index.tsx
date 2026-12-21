import { Link } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

export default function Pantalla() {
  return (
    <View style={styles.contenedor}>
      <Text accessibilityRole="header" style={styles.titulo}>
        Explorar
      </Text>
      <Text>Pantalla pendiente de construir.</Text>
      {/* Temporal del paso 5: se borra en el paso 8. */}
      <Link href="/dev-ui" style={styles.enlace}>
        Ver componentes base
      </Link>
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
  enlace: {
    marginTop: 24,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#1B1410',
    borderRadius: 4,
    fontWeight: '600',
    color: '#1B1410',
  },
});
