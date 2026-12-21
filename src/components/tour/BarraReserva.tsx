import { Text, View } from 'react-native';
import { Boton } from '@/components/ui';
import { useTextoGrande } from '@/hooks/useZonaSegura';
import { formatearUSD } from '@/lib/dinero';
import { type Idioma, t } from '@/lib/i18n';

type Props = {
  totalCents: number;
  depositoCents: number;
  idioma: Idioma;
  /** Hay una salida elegida: sin ella el botón queda deshabilitado. */
  puedeReservar: boolean;
  onReservar: () => void;
  /** Zona segura de abajo (la pantalla del tour no tiene pestañas). */
  insetInferior?: number;
};

/** Barra fija abajo con el total, el depósito y el botón Reservar (el único brasa). */
export function BarraReserva({
  totalCents,
  depositoCents,
  idioma,
  puedeReservar,
  onReservar,
  insetInferior = 0,
}: Props) {
  const grande = useTextoGrande();

  return (
    <View
      style={{ paddingBottom: insetInferior + 12 }}
      className="gap-sm border-t border-borde bg-hueso px-md pt-3"
      testID="barra-reserva"
    >
      <View className="flex-row flex-wrap items-center justify-between gap-x-md gap-y-sm">
        <View className="gap-0.5">
          <View className="flex-row gap-sm">
            <Text className="font-body text-etiqueta text-texto-suave">
              {t('Reserva.total', {}, idioma)}
            </Text>
            <Text className="font-label text-etiqueta text-carbon">
              {formatearUSD(totalCents, idioma)}
            </Text>
          </View>
          <View className="flex-row flex-wrap gap-x-sm">
            <Text className="font-body text-etiqueta text-texto-suave">
              {t('Reserva.depositoCorto', {}, idioma)}
            </Text>
            <Text className="font-label text-etiqueta text-carbon">
              {formatearUSD(depositoCents, idioma)}
            </Text>
          </View>
        </View>
        <View className={grande ? 'w-full' : undefined}>
          <Boton
            titulo={t('Reserva.reservar', {}, idioma)}
            onPress={onReservar}
            deshabilitado={!puedeReservar}
            accessibilityHint={
              puedeReservar ? undefined : t('Reserva.elegirPrimero', {}, idioma)
            }
            testID="boton-reservar"
          />
        </View>
      </View>
      {puedeReservar ? null : (
        <Text className="font-body text-etiqueta text-texto-suave">
          {t('Reserva.elegirPrimero', {}, idioma)}
        </Text>
      )}
    </View>
  );
}
