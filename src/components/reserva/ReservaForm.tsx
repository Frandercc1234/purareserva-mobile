import { type ComponentRef, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Aviso, Boton, Campo } from '@/components/ui';
import type { VarianteAviso } from '@/components/ui/Aviso';
import { useConexion } from '@/hooks/useConexion';
import {
  FASES_CON_RESERVA,
  type FasePago,
  usePagoReserva,
} from '@/hooks/usePagoReserva';
import type { SalidaReserva } from '@/hooks/useSalida';
import { useReducirMovimiento } from '@/hooks/useReducirMovimiento';
import { formatearUSD } from '@/lib/dinero';
import { type Idioma, t } from '@/lib/i18n';
import { camposDeZod, reservaSchema } from '@/lib/validaciones';
import { AvisoPrueba } from './AvisoPrueba';
import { ResumenReserva } from './ResumenReserva';

// Igual que la web: el tope es el de reservaSchema (50) o los cupos libres de la salida.
const MAX_PERSONAS = 50;

/** Orden de los campos en pantalla: el foco va al primero con error. */
const ORDEN = ['nombre', 'email', 'telefono', 'personas'] as const;
type CampoForm = (typeof ORDEN)[number];

type Props = {
  salida: SalidaReserva;
  personasIniciales?: number;
  idioma: Idioma;
  insetInferior?: number;
  onSalidaNoDisponible: (codigo: string) => void;
  onVerReservas: () => void;
};

function mensajeCampo(campo: string, idioma: Idioma): string {
  const clave = `Reserva.errores.${campo}`;
  const texto = t(clave, {}, idioma);
  return texto === clave ? t('Reserva.errores.VALIDACION', {}, idioma) : texto;
}

const AVISOS: Partial<
  Record<FasePago, { clave: string; variante: VarianteAviso }>
> = {
  incierto: { clave: 'Reserva.incierto', variante: 'aviso' },
  sinGuardar: { clave: 'Reserva.noSeGuardo', variante: 'error' },
  lleno: { clave: 'Reserva.lleno', variante: 'aviso' },
  errorLugar: { clave: 'Reserva.errorLugar', variante: 'error' },
  error: { clave: 'Reserva.errores.DESCONOCIDO', variante: 'error' },
  bloqueado: { clave: 'Reserva.bloqueado', variante: 'aviso' },
  pagando: { clave: 'Reserva.pagoAbierto', variante: 'info' },
  sinConfirmar: { clave: 'Reserva.sinConfirmar', variante: 'aviso' },
  vencida: { clave: 'Reserva.vencida', variante: 'aviso' },
  pagoInvalido: { clave: 'Reserva.pagoInvalido', variante: 'error' },
};

/**
 * Un solo mecanismo para todo lo que se anuncia en este formulario: `announceForAccessibility`
 * (en iOS, en cola para no cortar el foco). Los errores de campo se anuncian juntos en un solo
 * mensaje (los `Campo` van con `anunciarError={false}`) y los avisos de la barra de pago
 * (error definitivo, límite, etc.) se anuncian una vez cuando aparecen. El rol `alert` solo
 * no alcanza: en iOS no anuncia nada.
 */
function anunciar(mensaje: string) {
  if (Platform.OS === 'ios') {
    AccessibilityInfo.announceForAccessibilityWithOptions(mensaje, {
      queue: true,
    });
  } else {
    AccessibilityInfo.announceForAccessibility(mensaje);
  }
}

export function ReservaForm({
  salida,
  personasIniciales,
  idioma,
  insetInferior = 0,
  onSalidaNoDisponible,
  onVerReservas,
}: Props) {
  const conectado = useConexion();
  const reducirMovimiento = useReducirMovimiento();

  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [telefono, setTelefono] = useState('');
  const [idiomaReserva, setIdiomaReserva] = useState<Idioma>(idioma);
  const maximo = Math.max(1, Math.min(MAX_PERSONAS, salida.libres));
  const [personasElegidas, setPersonas] = useState(() =>
    personasIniciales && personasIniciales >= 1 ? personasIniciales : 1,
  );
  const personas = Math.min(personasElegidas, maximo);
  const [errores, setErrores] = useState<Partial<Record<CampoForm, string>>>(
    {},
  );

  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const nombreRef = useRef<ComponentRef<typeof TextInput>>(null);
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const telefonoRef = useRef<ComponentRef<typeof TextInput>>(null);
  const valorPersonas = useRef<ComponentRef<typeof Text>>(null);
  const posicionForm = useRef(0);
  const posiciones = useRef<Partial<Record<CampoForm, number>>>({});

  /** Lleva el scroll para que el campo quede arriba, visible sobre el teclado. */
  const irA = (campo: CampoForm) => {
    const y = posicionForm.current + (posiciones.current[campo] ?? 0);
    scroll.current?.scrollTo({
      y: Math.max(0, y - 16),
      animated: !reducirMovimiento,
    });
  };

  /**
   * Muestra los errores, lleva el foco al primero y anuncia una sola vez. Devuelve false
   * si ninguno es un campo de la pantalla (p. ej. salida_id o idioma).
   */
  const mostrarErrores = (campos: Record<string, string>): boolean => {
    const conError = ORDEN.filter((c) => c in campos);
    const nuevos: Partial<Record<CampoForm, string>> = {};
    for (const c of conError) nuevos[c] = mensajeCampo(c, idioma);
    setErrores(nuevos);

    const primero = conError[0];
    if (!primero) return false;
    irA(primero);
    if (primero === 'personas') {
      // El foco del lector va al valor ("2 personas"): es el elemento accesible del grupo.
      // En la web no hay identificador de nodo nativo: findNodeHandle de react-native-web
      // lanza un error, así que no se llama. En iOS y Android queda igual.
      if (Platform.OS !== 'web') {
        const nodo = findNodeHandle(valorPersonas.current);
        if (nodo) AccessibilityInfo.setAccessibilityFocus(nodo);
      }
    } else {
      const entradas = {
        nombre: nombreRef,
        email: emailRef,
        telefono: telefonoRef,
      };
      entradas[primero].current?.focus();
    }
    const lista = conError
      .map((c) => t(`Reserva.camposLista.${c}`, {}, idioma))
      .join(', ');
    anunciar(t('Reserva.revisar', { campos: lista }, idioma));
    return true;
  };

  const {
    fase,
    mensajeError,
    pagar,
    abrirPago,
    reintentarGuardar,
    empezarDeNuevo,
  } = usePagoReserva({ onSalidaNoDisponible, onCampos: mostrarErrores });

  const total = salida.tour.precio_cents * personas;
  // Mismo cálculo que `crear_reserva` y el asistente de la web.
  const deposito = Math.round((total * salida.negocio.deposito_pct) / 100);
  const nombreTour =
    idioma === 'en' ? salida.tour.nombre_en : salida.tour.nombre_es;

  const conReserva = FASES_CON_RESERVA.has(fase);
  const bloqueado = conReserva || fase === 'enviando';

  const enviar = () => {
    Keyboard.dismiss();
    const datos = {
      salida_id: salida.id,
      nombre,
      email,
      telefono,
      personas,
      idioma: idiomaReserva,
    };
    const r = reservaSchema.safeParse(datos);
    if (!r.success) {
      mostrarErrores(camposDeZod(r.error));
      return;
    }
    setErrores({});
    void pagar(r.data);
  };

  const cambiar =
    (campo: CampoForm, fijar: (v: string) => void) => (valor: string) => {
      fijar(valor);
      if (errores[campo]) setErrores((e) => ({ ...e, [campo]: undefined }));
    };

  // Aviso según la fase, arriba del botón (siempre visible).
  const avisoFase = AVISOS[fase];
  const aviso = avisoFase
    ? {
        texto:
          fase === 'error' && mensajeError
            ? mensajeError
            : t(avisoFase.clave, {}, idioma),
        variante: avisoFase.variante,
      }
    : null;

  // Los avisos de error o de atención se anuncian una sola vez cuando aparecen (el rol
  // `alert` no hace nada en iOS). El informativo ("pago abierto") no se anuncia.
  // Al pasar a "confirmada" (al volver de Stripe) también se anuncia, con el título que ya
  // existe; sin esto VoiceOver no dice nada cuando cambia la pantalla.
  const textoAnunciado =
    fase === 'confirmada'
      ? t('Reserva.confirmadaTitulo', {}, idioma)
      : aviso && aviso.variante !== 'info'
        ? aviso.texto
        : null;
  useEffect(() => {
    if (textoAnunciado) anunciar(textoAnunciado);
  }, [textoAnunciado]);

  if (fase === 'confirmada') {
    return (
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-md px-md pb-lg"
      >
        <Aviso
          variante="exito"
          titulo={t('Reserva.confirmadaTitulo', {}, idioma)}
          testID="reserva-confirmada"
        >
          {t('Reserva.confirmadaTexto', {}, idioma)}
        </Aviso>
        <ResumenReserva
          tour={nombreTour}
          negocio={salida.negocio.nombre}
          iniciaEn={salida.inicia_en}
          personas={personas}
          totalCents={total}
          depositoCents={deposito}
          idioma={idioma}
        />
        <Boton
          titulo={t('Reserva.verMisReservas', {}, idioma)}
          variante="secundario"
          onPress={onVerReservas}
        />
      </ScrollView>
    );
  }

  // Botón principal (el único brasa de la pantalla) según la fase.
  // Con 'pagoInvalido' no hay botón principal: la reserva quedó en Mis reservas.
  const conBoton = fase !== 'pagoInvalido';
  let boton: { titulo: string; onPress: () => void; cargando?: boolean };
  if (fase === 'sinGuardar') {
    boton = {
      titulo: t('Reserva.guardarYAbrir', {}, idioma),
      onPress: () => void reintentarGuardar(),
    };
  } else if (fase === 'bloqueado') {
    boton = {
      titulo: t('Reserva.abrirPago', {}, idioma),
      onPress: () => void abrirPago(),
    };
  } else if (fase === 'pagando' || fase === 'sinConfirmar') {
    boton = {
      titulo: t('Reserva.reabrirPago', {}, idioma),
      onPress: () => void abrirPago(),
    };
  } else if (fase === 'esperando') {
    boton = {
      titulo: t('Reserva.esperando', {}, idioma),
      onPress: () => undefined,
      cargando: true,
    };
  } else if (fase === 'vencida') {
    boton = {
      titulo: t('Reserva.empezarDeNuevo', {}, idioma),
      onPress: empezarDeNuevo,
    };
  } else {
    boton = {
      titulo: t(
        'Reserva.pagar',
        { monto: formatearUSD(deposito, idioma) },
        idioma,
      ),
      onPress: enviar,
      cargando: fase === 'enviando',
    };
  }
  // Sin conexión no se puede crear la reserva ni abrir el pago (empezar de nuevo sí).
  // Guardar el token y empezar de nuevo son locales: no dependen de la red.
  const sinRed =
    !conectado &&
    fase !== 'esperando' &&
    fase !== 'vencida' &&
    fase !== 'sinGuardar' &&
    fase !== 'pagoInvalido';

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      className="flex-1"
    >
      <ScrollView
        ref={scroll}
        className="flex-1"
        contentContainerClassName="px-md pb-lg"
        keyboardShouldPersistTaps="handled"
      >
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.5}
          className="font-display text-titulo uppercase text-carbon"
        >
          {t('Reserva.titulo', {}, idioma)}
        </Text>

        <View className="mt-md">
          <ResumenReserva
            tour={nombreTour}
            negocio={salida.negocio.nombre}
            iniciaEn={salida.inicia_en}
            personas={personas}
            totalCents={total}
            depositoCents={deposito}
            idioma={idioma}
          />
        </View>

        <View
          className="mt-lg gap-md"
          onLayout={(e) => {
            posicionForm.current = e.nativeEvent.layout.y;
          }}
        >
          <Aviso testID="aviso-demo">
            {t('Reserva.avisoDemo', {}, idioma)}
          </Aviso>
          <View
            onLayout={(e) => {
              posiciones.current.nombre = e.nativeEvent.layout.y;
            }}
          >
            <Campo
              ref={nombreRef}
              etiqueta={t('Reserva.nombre', {}, idioma)}
              value={nombre}
              onChangeText={cambiar('nombre', setNombre)}
              error={errores.nombre}
              anunciarError={false}
              deshabilitado={bloqueado}
              autoComplete="name"
              textContentType="name"
              autoCapitalize="words"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => emailRef.current?.focus()}
              onFocus={() => irA('nombre')}
              testID="campo-nombre"
            />
          </View>
          <View
            onLayout={(e) => {
              posiciones.current.email = e.nativeEvent.layout.y;
            }}
          >
            <Campo
              ref={emailRef}
              etiqueta={t('Reserva.email', {}, idioma)}
              value={email}
              onChangeText={cambiar('email', setEmail)}
              error={errores.email}
              anunciarError={false}
              deshabilitado={bloqueado}
              keyboardType="email-address"
              autoComplete="email"
              textContentType="emailAddress"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => telefonoRef.current?.focus()}
              onFocus={() => irA('email')}
              testID="campo-email"
            />
          </View>
          <View
            onLayout={(e) => {
              posiciones.current.telefono = e.nativeEvent.layout.y;
            }}
          >
            <Campo
              ref={telefonoRef}
              etiqueta={t('Reserva.telefono', {}, idioma)}
              value={telefono}
              onChangeText={cambiar('telefono', setTelefono)}
              error={errores.telefono}
              anunciarError={false}
              deshabilitado={bloqueado}
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              placeholder={t('Reserva.telefonoEjemplo', {}, idioma)}
              onFocus={() => irA('telefono')}
              testID="campo-telefono"
            />
          </View>

          <View
            onLayout={(e) => {
              posiciones.current.personas = e.nativeEvent.layout.y;
            }}
            className="gap-1"
          >
            <Text className="font-label text-etiqueta text-carbon">
              {t('Reserva.personas', {}, idioma)}
            </Text>
            <View className="flex-row items-center gap-sm">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Reserva.quitarUna', {}, idioma)}
                accessibilityState={{ disabled: bloqueado || personas <= 1 }}
                disabled={bloqueado || personas <= 1}
                onPress={() => setPersonas(Math.max(1, personas - 1))}
                testID="personas-menos"
                className="h-[44px] w-[44px] items-center justify-center rounded-control border border-borde-control bg-superficie active:opacity-80"
              >
                <Text className="font-label text-[20px] text-carbon">−</Text>
              </Pressable>
              <Text
                ref={valorPersonas}
                accessibilityLiveRegion="polite"
                accessibilityLabel={t(
                  'Reserva.cantPersonas',
                  { n: personas },
                  idioma,
                )}
                className="min-w-[40px] text-center font-label text-[18px] text-carbon"
                testID="personas-valor"
              >
                {personas}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Reserva.sumarUna', {}, idioma)}
                accessibilityState={{
                  disabled: bloqueado || personas >= maximo,
                }}
                disabled={bloqueado || personas >= maximo}
                onPress={() => setPersonas(Math.min(maximo, personas + 1))}
                testID="personas-mas"
                className="h-[44px] w-[44px] items-center justify-center rounded-control border border-borde-control bg-superficie active:opacity-80"
              >
                <Text className="font-label text-[20px] text-carbon">+</Text>
              </Pressable>
            </View>
            {errores.personas ? (
              <Text
                accessibilityRole="alert"
                className="font-label text-etiqueta text-error"
              >
                {errores.personas}
              </Text>
            ) : (
              <Text className="font-body text-etiqueta text-texto-suave">
                {t('Reserva.personasAyuda', { max: maximo }, idioma)}
              </Text>
            )}
          </View>

          <View className="gap-1">
            <Text className="font-label text-etiqueta text-carbon">
              {t('Comun.idioma', {}, idioma)}
            </Text>
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel={t('Comun.idioma', {}, idioma)}
              className="flex-row"
            >
              {(['es', 'en'] as const).map((opcion, i) => {
                const elegido = idiomaReserva === opcion;
                return (
                  <Pressable
                    key={opcion}
                    accessibilityRole="radio"
                    accessibilityLabel={t(`Comun.${opcion}`, {}, idioma)}
                    accessibilityState={{
                      selected: elegido,
                      checked: elegido,
                      disabled: bloqueado,
                    }}
                    disabled={bloqueado}
                    onPress={() => setIdiomaReserva(opcion)}
                    testID={`idioma-${opcion}`}
                    className={`min-h-[44px] flex-1 items-center justify-center border px-2 py-1 ${
                      i === 0
                        ? 'rounded-l-control'
                        : 'rounded-r-control border-l-0'
                    } ${
                      elegido
                        ? 'border-carbon bg-carbon'
                        : 'border-borde-control bg-superficie'
                    }`}
                  >
                    <Text
                      className={`font-label text-etiqueta ${
                        elegido ? 'text-hueso' : 'text-carbon'
                      }`}
                    >
                      {t(`Comun.${opcion}`, {}, idioma)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <AvisoPrueba idioma={idioma} />
        </View>
      </ScrollView>

      <View
        style={{ paddingBottom: insetInferior + 12 }}
        className="gap-sm border-t border-borde bg-hueso px-md pt-3"
        testID="barra-pago"
      >
        {aviso ? (
          <Aviso variante={aviso.variante} testID="aviso-pago">
            {aviso.texto}
          </Aviso>
        ) : null}
        {fase === 'lleno' ||
        fase === 'pagoInvalido' ||
        fase === 'sinConfirmar' ? (
          <Boton
            titulo={t('Reserva.verMisReservas', {}, idioma)}
            variante="secundario"
            onPress={onVerReservas}
          />
        ) : null}
        {sinRed ? (
          <Text className="font-body text-etiqueta text-texto-suave">
            {t('Reserva.sinConexionPagar', {}, idioma)}
          </Text>
        ) : null}
        {conBoton ? (
          <Boton
            titulo={boton.titulo}
            onPress={boton.onPress}
            cargando={boton.cargando}
            deshabilitado={sinRed}
            accessibilityHint={
              sinRed ? t('Reserva.sinConexionPagar', {}, idioma) : undefined
            }
            testID="boton-pagar"
          />
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}
