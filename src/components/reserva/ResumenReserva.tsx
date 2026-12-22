import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { formatearUSD } from '@/lib/dinero';
import { formatearCorto } from '@/lib/fechas';
import { type Idioma, t } from '@/lib/i18n';

type Props = {
  tour: string;
  negocio: string;
  iniciaEn: string;
  personas: number;
  totalCents: number;
  depositoCents: number;
  idioma: Idioma;
  /** Por defecto "Depósito a pagar ahora" (reservar). El detalle dice si ya se pagó. */
  etiquetaDeposito?: string;
};

function Fila({
  etiqueta,
  children,
  primera,
}: {
  etiqueta: string;
  children: ReactNode;
  primera?: boolean;
}) {
  return (
    <View
      accessible
      className={`flex-row flex-wrap justify-between gap-x-md py-sm ${
        primera ? '' : 'border-t border-borde'
      }`}
    >
      <Text className="font-body text-cuerpo text-texto-suave">{etiqueta}</Text>
      <Text className="shrink font-label text-cuerpo text-carbon">
        {children}
      </Text>
    </View>
  );
}

/** Resumen de la reserva: tour, negocio, fecha, personas, total, depósito y saldo. */
export function ResumenReserva({
  tour,
  negocio,
  iniciaEn,
  personas,
  totalCents,
  depositoCents,
  idioma,
  etiquetaDeposito,
}: Props) {
  const usd = (c: number) => formatearUSD(c, idioma);
  return (
    <View
      testID="resumen-reserva"
      className="rounded-tarjeta border border-borde bg-superficie p-md"
    >
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={1.5}
        className="font-display text-subtitulo uppercase text-carbon"
      >
        {tour}
      </Text>
      <Text className="font-label text-etiqueta text-texto-suave">
        {negocio}
      </Text>
      <View className="mt-sm">
        <Fila etiqueta={t('ReservaPagina.fecha', {}, idioma)} primera>
          {formatearCorto(iniciaEn, idioma)}
        </Fila>
        <Fila etiqueta={t('Reserva.personas', {}, idioma)}>
          {t('Reserva.cantPersonas', { n: personas }, idioma)}
        </Fila>
        <Fila etiqueta={t('Reserva.total', {}, idioma)}>{usd(totalCents)}</Fila>
        <Fila
          etiqueta={etiquetaDeposito ?? t('Reserva.depositoAhora', {}, idioma)}
        >
          {usd(depositoCents)}
        </Fila>
        <Fila etiqueta={t('Reserva.saldo', {}, idioma)}>
          {usd(totalCents - depositoCents)}
        </Fila>
      </View>
    </View>
  );
}
