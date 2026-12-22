import { onlineManager } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { AgendaDia } from '@/components/operador/AgendaDia';
import { LoginForm } from '@/components/operador/LoginForm';
import { Aviso, Boton, Cargando, ErrorCarga, Vacio } from '@/components/ui';
import { estadoCarga } from '@/hooks/estadoCarga';
import { type SalidaAgenda, useAgenda } from '@/hooks/useAgenda';
import { useNegocioPropio } from '@/hooks/useNegocioPropio';
import { useSesionDueno } from '@/hooks/useSesionDueno';
import { useInsetSuperior } from '@/hooks/useZonaSegura';
import { diaCR, formatearDia } from '@/lib/fechas';
import { type Idioma, t, useIdioma } from '@/lib/i18n';
import { capitalizar } from '@/lib/texto';

/** Agrupa la agenda por día calendario de Costa Rica, en el orden recibido. */
function agruparPorDia(salidas: readonly SalidaAgenda[], idioma: Idioma) {
  const grupos: { dia: string; titulo: string; salidas: SalidaAgenda[] }[] = [];
  for (const s of salidas) {
    const dia = diaCR(s.inicia_en);
    let grupo = grupos.find((g) => g.dia === dia);
    if (!grupo) {
      grupo = {
        dia,
        titulo: capitalizar(formatearDia(s.inicia_en, idioma)),
        salidas: [],
      };
      grupos.push(grupo);
    }
    grupo.salidas.push(s);
  }
  return grupos;
}

/** Agenda del dueño con sesión. Solo lectura: mirar y cerrar sesión. */
function Panel({
  idioma,
  top,
  cerrarSesion,
}: {
  idioma: Idioma;
  top: number;
  cerrarSesion: () => Promise<void>;
}) {
  const router = useRouter();
  const negocio = useNegocioPropio();
  const agenda = useAgenda();
  const [refrescando, setRefrescando] = useState(false);

  const refrescar = async () => {
    setRefrescando(true);
    try {
      // Sin conexión un refetch queda en pausa y el spinner giraría sin fin.
      if (!onlineManager.isOnline()) return;
      // refetch ignora `enabled`: sin negocio solo se refresca la consulta del negocio.
      if (negocio.data) {
        await Promise.all([negocio.refetch(), agenda.refetch()]);
      } else {
        await negocio.refetch();
      }
    } finally {
      setRefrescando(false);
    }
  };

  const botonCerrar = (
    <Boton
      titulo={t('Operador.cerrarSesion', {}, idioma)}
      variante="secundario"
      onPress={() => void cerrarSesion()}
      testID="boton-cerrar-sesion"
    />
  );

  const estadoNegocio = estadoCarga(negocio);
  const estadoAgenda = estadoCarga(agenda);
  const avisoNoActualizo = agenda.isError ? (
    <Aviso variante="aviso" testID="aviso-no-actualizo">
      {t('Operador.noSeActualizo', {}, idioma)}
    </Aviso>
  ) : null;

  let cuerpo: React.ReactElement;
  if (estadoNegocio === 'cargando') {
    cuerpo = <Cargando lineas={4} etiqueta={t('Comun.cargando', {}, idioma)} />;
  } else if (estadoNegocio !== 'datos') {
    cuerpo = (
      <ErrorCarga
        mensaje={
          estadoNegocio === 'sinConexion'
            ? t('Red.sinConexionCorto', {}, idioma)
            : t('Operador.errorCarga', {}, idioma)
        }
        etiquetaReintentar={t('Comun.reintentar', {}, idioma)}
        onReintentar={() => void refrescar()}
      />
    );
  } else if (!negocio.data) {
    // La cuenta existe pero no tiene negocio: la app no lo crea (eso es del panel web).
    cuerpo = (
      <View className="gap-md">
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.5}
          className="font-display text-titulo uppercase text-carbon"
        >
          {t('Comun.panelOperador', {}, idioma)}
        </Text>
        <Aviso variante="info" testID="sin-negocio">
          {t('Operador.sinNegocio', {}, idioma)}
        </Aviso>
        {botonCerrar}
      </View>
    );
  } else {
    let agendaVista: React.ReactElement;
    if (estadoAgenda === 'cargando') {
      agendaVista = (
        <Cargando lineas={4} etiqueta={t('Comun.cargando', {}, idioma)} />
      );
    } else if (estadoAgenda !== 'datos') {
      agendaVista = (
        <ErrorCarga
          mensaje={
            estadoAgenda === 'sinConexion'
              ? t('Red.sinConexionCorto', {}, idioma)
              : t('Operador.errorCarga', {}, idioma)
          }
          etiquetaReintentar={t('Comun.reintentar', {}, idioma)}
          onReintentar={() => void refrescar()}
        />
      );
    } else if (!agenda.data || agenda.data.length === 0) {
      agendaVista = (
        <View>
          {avisoNoActualizo}
          <Vacio
            mensaje={t('Operador.sinSalidas', {}, idioma)}
            testID="agenda-vacia"
          />
        </View>
      );
    } else {
      agendaVista = (
        <View>
          {avisoNoActualizo}
          {agruparPorDia(agenda.data, idioma).map((g) => (
            <AgendaDia
              key={g.dia}
              titulo={g.titulo}
              salidas={g.salidas}
              idioma={idioma}
            />
          ))}
        </View>
      );
    }

    cuerpo = (
      <View>
        <Text className="font-label text-etiqueta text-texto-suave">
          {t('Comun.panelOperador', {}, idioma)}
        </Text>
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.5}
          className="mt-sm font-display text-titulo uppercase text-carbon"
          testID="operador-negocio"
        >
          {negocio.data.nombre}
        </Text>
        <Text className="mt-sm font-body text-cuerpo text-texto-suave">
          {t('Operador.proximos', {}, idioma)}
        </Text>
        <View className="mt-lg flex-row flex-wrap gap-sm">
          <Boton
            titulo={t('Operador.verReservas', {}, idioma)}
            variante="secundario"
            onPress={() => router.push('/operador/reservas')}
            testID="boton-ver-reservas"
          />
          {botonCerrar}
        </View>
        <View className="mt-md">{agendaVista}</View>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ paddingTop: top }}
      className="flex-1 bg-hueso"
      contentContainerClassName="px-md pb-lg pt-sm"
      refreshControl={
        <RefreshControl
          refreshing={refrescando}
          onRefresh={() => void refrescar()}
        />
      }
      testID="panel-operador"
    >
      {cuerpo}
    </ScrollView>
  );
}

export default function Operador() {
  const idioma = useIdioma();
  const top = useInsetSuperior();
  const sesion = useSesionDueno();

  if (sesion.estado === 'cargando') {
    return (
      <View style={{ paddingTop: top }} className="flex-1 bg-hueso">
        <Cargando lineas={4} etiqueta={t('Comun.cargando', {}, idioma)} />
      </View>
    );
  }

  if (sesion.estado === 'sin-sesion') {
    return (
      <View className="flex-1 bg-hueso">
        <LoginForm
          idioma={idioma}
          iniciarSesion={sesion.iniciarSesion}
          avisoSesion={sesion.avisoSesion}
          insetSuperior={top}
        />
      </View>
    );
  }

  return <Panel idioma={idioma} top={top} cerrarSesion={sesion.cerrarSesion} />;
}
