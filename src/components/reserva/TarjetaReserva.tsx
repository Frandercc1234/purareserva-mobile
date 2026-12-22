import { Text, View } from 'react-native';
import { Badge } from '@/components/ui/Badge';
import { Tarjeta } from '@/components/ui/Tarjeta';
import { formatearUSD } from '@/lib/dinero';
import { formatearCorto } from '@/lib/fechas';
import { type Idioma, t } from '@/lib/i18n';
import {
  etiquetaDeposito,
  etiquetaReserva,
  nombreTour,
  notaEstado,
  type ReservaGuardada,
  textoEstado,
  varianteEstado,
} from '@/lib/misReservas';

type Props = {
  reserva: ReservaGuardada;
  idioma: Idioma;
  onPress: () => void;
};

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <View className="flex-row flex-wrap justify-between gap-x-md py-1">
      <Text className="font-body text-cuerpo text-texto-suave">{etiqueta}</Text>
      <Text className="shrink font-label text-cuerpo text-carbon">{valor}</Text>
    </View>
  );
}

/**
 * Reserva en la lista de Mis reservas (maqueta `mis-reservas.html`). El lector de pantalla
 * la lee como una sola unidad: estado, tour, negocio, fecha y personas.
 */
export function TarjetaReserva({ reserva, idioma, onPress }: Props) {
  const usd = (c: number) => formatearUSD(c, idioma);
  const nota =
    reserva.estado === 'pendiente_pago'
      ? notaEstado(reserva.estado, idioma)
      : null;
  return (
    <Tarjeta
      onPress={onPress}
      accessibilityLabel={etiquetaReserva(reserva, idioma)}
      testID={`reserva-${reserva.huella}`}
    >
      <View className="flex-row flex-wrap items-center justify-between gap-sm">
        <Badge
          texto={textoEstado(reserva.estado, idioma)}
          variante={varianteEstado(reserva.estado)}
        />
        <Text className="font-label text-etiqueta text-texto-suave">
          {formatearCorto(reserva.inicia_en, idioma)}
        </Text>
      </View>
      <Text
        maxFontSizeMultiplier={1.5}
        className="mt-sm font-display text-subtitulo uppercase text-carbon"
      >
        {nombreTour(reserva, idioma)}
      </Text>
      <Text className="font-label text-etiqueta text-texto-suave">
        {reserva.negocio.nombre}
      </Text>
      <View className="mt-sm">
        <Dato
          etiqueta={t('ReservaPagina.personas', {}, idioma)}
          valor={t('Reserva.cantPersonas', { n: reserva.personas }, idioma)}
        />
        <Dato
          etiqueta={t('ReservaPagina.total', {}, idioma)}
          valor={usd(reserva.total_cents)}
        />
        <Dato
          etiqueta={etiquetaDeposito(reserva.estado, idioma)}
          valor={usd(reserva.deposito_cents)}
        />
      </View>
      {nota ? (
        <Text className="mt-sm font-body text-cuerpo text-texto-suave">
          {nota}
        </Text>
      ) : null}
    </Tarjeta>
  );
}
