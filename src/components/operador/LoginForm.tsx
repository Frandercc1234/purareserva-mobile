import { type ComponentRef, useRef, useState } from 'react';
import {
  AccessibilityInfo,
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
import { useConexion } from '@/hooks/useConexion';
import { type Idioma, t } from '@/lib/i18n';
import type { ResultadoLogin } from '@/lib/sesion';
import { camposDeZod, loginSchema } from '@/lib/validaciones';

type Props = {
  idioma: Idioma;
  iniciarSesion: (email: string, password: string) => Promise<ResultadoLogin>;
  /** 'expirada': la sesión venció y la app volvió al login. */
  avisoSesion?: 'expirada' | null;
  insetSuperior?: number;
};

type CampoLogin = 'email' | 'password';
const ORDEN: readonly CampoLogin[] = ['email', 'password'];

function anunciar(mensaje: string) {
  if (Platform.OS === 'ios') {
    AccessibilityInfo.announceForAccessibilityWithOptions(mensaje, {
      queue: true,
    });
  } else {
    AccessibilityInfo.announceForAccessibility(mensaje);
  }
}

/**
 * Login del dueño: único formulario del modo operador (el resto es solo lectura). Valida
 * con `loginSchema`, anuncia los errores y lleva el foco al primer campo con error. El
 * botón no es brasa: la regla de la brasa es solo Reservar, Pagar y Enviar.
 */
export function LoginForm({
  idioma,
  iniciarSesion,
  avisoSesion,
  insetSuperior = 0,
}: Props) {
  const conectado = useConexion();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [verPassword, setVerPassword] = useState(false);
  const [errores, setErrores] = useState<Partial<Record<CampoLogin, string>>>(
    {},
  );
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const enviar = async () => {
    Keyboard.dismiss();
    setErrorEnvio(null);
    const r = loginSchema.safeParse({ email: email.trim(), password });
    if (!r.success) {
      const campos = camposDeZod(r.error);
      const conError = ORDEN.filter((c) => c in campos);
      const nuevos: Partial<Record<CampoLogin, string>> = {};
      for (const c of conError)
        nuevos[c] = t(`Operador.login.errores.${c}`, {}, idioma);
      setErrores(nuevos);
      const primero = conError[0];
      if (primero === 'email') emailRef.current?.focus();
      else if (primero === 'password') passwordRef.current?.focus();
      anunciar(
        t(
          'Operador.login.revisar',
          {
            campos: conError
              .map((c) => t(`Operador.login.${c}`, {}, idioma))
              .join(', '),
          },
          idioma,
        ),
      );
      return;
    }
    setErrores({});
    setEnviando(true);
    try {
      const res = await iniciarSesion(r.data.email, r.data.password);
      if (!res.ok) {
        const texto = t(`Operador.login.errores.${res.error}`, {}, idioma);
        setErrorEnvio(texto);
        anunciar(texto);
      }
    } finally {
      setEnviando(false);
    }
  };

  const limpiar = (campo: CampoLogin, fijar: (v: string) => void) => {
    return (valor: string) => {
      fijar(valor);
      if (errores[campo]) setErrores((e) => ({ ...e, [campo]: undefined }));
      if (errorEnvio) setErrorEnvio(null);
    };
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      className="flex-1"
    >
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-md px-md pb-lg"
        contentContainerStyle={{ paddingTop: insetSuperior + 8 }}
        keyboardShouldPersistTaps="handled"
        testID="login-operador"
      >
        <View>
          <Text className="font-label text-etiqueta text-texto-suave">
            {t('Comun.panelOperador', {}, idioma)}
          </Text>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.5}
            className="mt-sm font-display text-titulo uppercase text-carbon"
          >
            {t('Operador.login.titulo', {}, idioma)}
          </Text>
        </View>

        {avisoSesion === 'expirada' ? (
          <Aviso variante="aviso" testID="aviso-sesion-vencida">
            {t('Operador.login.sesionVencida', {}, idioma)}
          </Aviso>
        ) : null}

        <Text className="font-body text-cuerpo text-texto-suave">
          {t('Operador.login.explicacion', {}, idioma)}
        </Text>

        <Campo
          ref={emailRef}
          etiqueta={t('Operador.login.email', {}, idioma)}
          value={email}
          onChangeText={limpiar('email', setEmail)}
          error={errores.email}
          anunciarError={false}
          deshabilitado={enviando}
          keyboardType="email-address"
          autoComplete="email"
          textContentType="username"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => passwordRef.current?.focus()}
          testID="login-email"
        />
        <View>
          <Campo
            ref={passwordRef}
            etiqueta={t('Operador.login.password', {}, idioma)}
            value={password}
            onChangeText={limpiar('password', setPassword)}
            error={errores.password}
            anunciarError={false}
            deshabilitado={enviando}
            secureTextEntry={!verPassword}
            autoComplete="current-password"
            textContentType="password"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="go"
            onSubmitEditing={() => void enviar()}
            testID="login-password"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(
              verPassword ? 'Operador.login.ocultar' : 'Operador.login.mostrar',
              {},
              idioma,
            )}
            onPress={() => setVerPassword((v) => !v)}
            testID="login-ver-password"
            className="min-h-[44px] min-w-[44px] justify-center self-start active:opacity-80"
          >
            <Text className="font-label text-etiqueta text-carbon underline">
              {t(
                verPassword
                  ? 'Operador.login.ocultar'
                  : 'Operador.login.mostrar',
                {},
                idioma,
              )}
            </Text>
          </Pressable>
        </View>

        {errorEnvio ? (
          <Aviso variante="error" testID="login-error">
            {errorEnvio}
          </Aviso>
        ) : null}
        {!conectado ? (
          <Text className="font-body text-etiqueta text-texto-suave">
            {t('Operador.login.sinConexion', {}, idioma)}
          </Text>
        ) : null}
        <Boton
          titulo={t(
            enviando ? 'Operador.login.entrando' : 'Operador.login.entrar',
            {},
            idioma,
          )}
          accessibilityLabel={t('Operador.login.entrar', {}, idioma)}
          accessibilityHint={
            !conectado ? t('Operador.login.sinConexion', {}, idioma) : undefined
          }
          variante="secundario"
          cargando={enviando}
          deshabilitado={!conectado}
          onPress={() => void enviar()}
          testID="login-entrar"
        />

        <View
          testID="usuarios-prueba"
          className="gap-1 rounded-tarjeta border border-borde bg-superficie p-md"
        >
          <Text
            accessibilityRole="header"
            className="font-label text-etiqueta text-carbon"
          >
            {t('Operador.prueba.titulo', {}, idioma)}
          </Text>
          <Text className="font-body text-etiqueta text-texto-suave">
            {t('Operador.prueba.texto', {}, idioma)}
          </Text>
          <Text selectable className="font-body text-cuerpo text-carbon">
            {t('Operador.prueba.dueno1', {}, idioma)}
          </Text>
          <Text selectable className="font-body text-cuerpo text-carbon">
            {t('Operador.prueba.dueno2', {}, idioma)}
          </Text>
          <Text selectable className="font-body text-cuerpo text-carbon">
            {t('Operador.prueba.password', {}, idioma)}
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
