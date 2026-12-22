import { Text, View } from 'react-native';
import { Badge } from '@/components/ui/Badge';
import { Tarjeta } from '@/components/ui/Tarjeta';
import { formatearUSD } from '@/lib/dinero';
import { formatearCorto } from '@/lib/fechas';
import { type Idioma, t } from '@/lib/i18n';
import { textoEstado, varianteEstado } from '@/lib/misReservas';

/**
 * Reserva del negocio vista por el dueño. Solo los datos que la pantalla necesita: sin
 * correo ni teléfono del cliente (el hook tampoco los pide).
 */
export type ReservaOperadorFila = {
  id: string;
  nombre: string;
  personas: number;
  estado:
    'pendiente_pago' | 'confirmada' | 'cancelada' | 'reembolsada' | 'expirada';
  deposito_cents: number;
  inicia_en: string;
  tour_nombre: string;
};

type Props = { reserva: ReservaOperadorFila; idioma: Idioma };

export function ReservaFila({ reserva, idioma }: Props) {
  const estado = textoEstado(reserva.estado, idioma);
  const fecha = formatearCorto(reserva.inicia_en, idioma);
  const personas = t('Reserva.cantPersonas', { n: reserva.personas }, idioma);
  const deposito = t(
    'Operador.reservas.deposito',
    { monto: formatearUSD(reserva.deposito_cents, idioma) },
    idioma,
  );

  return (
    <Tarjeta
      accessibilityLabel={`${estado}, ${reserva.nombre}, ${reserva.tour_nombre}, ${fecha}, ${personas}, ${deposito}`}
      testID={`reserva-operador-${reserva.id}`}
    >
      <View className="flex-row flex-wrap items-center justify-between gap-sm">
        <Badge texto={estado} variante={varianteEstado(reserva.estado)} />
        <Text className="font-label text-etiqueta text-texto-suave">
          {fecha}
        </Text>
      </View>
      <Text className="mt-sm font-label text-cuerpo text-carbon">
        {reserva.nombre}
      </Text>
      <Text className="font-body text-cuerpo text-carbon">
        {reserva.tour_nombre}
      </Text>
      <Text className="font-body text-etiqueta text-texto-suave">
        {`${personas} · ${deposito}`}
      </Text>
    </Tarjeta>
  );
}
