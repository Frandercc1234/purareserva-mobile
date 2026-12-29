#!/usr/bin/env bash
# Corre dentro de android-emulator-runner, con el emulador ya encendido.
# Uso: e2e-emulador.sh <apk> <carpeta de flujos>
set -euo pipefail
apk="$1"
flujos="$2"
diagnostico="$RUNNER_TEMP/diagnostico"
mkdir -p "$diagnostico"

preparar_emulador() {
  # Búfer grande: con el de por defecto el logcat pierde el arranque y no se ve qué pasó.
  adb logcat -G 16M || true
  adb shell wm dismiss-keyguard
  adb shell svc power stayon true
  # Un ANR de otro proceso del sistema (el launcher, que sigue cargando justo después del
  # arranque) pone un diálogo encima de la app y tapa sus elementos aunque estén ahí. Pasó en
  # la corrida con caché: la captura mostraba Explorar completo bajo "Pixel Launcher isn't
  # responding". El ajuste evita los diálogos nuevos; el force-stop cierra el que haya quedado
  # del arranque (el sistema vuelve a abrir el launcher solo). Si la app falla de verdad, deja
  # de existir y las aserciones siguen fallando.
  adb shell settings put global hide_error_dialogs 1
  adb shell am force-stop com.google.android.apps.nexuslauncher
  # Sin la bienvenida de Chrome, que taparía Stripe Checkout.
  adb shell 'echo "_ --disable-fre --no-first-run --no-default-browser-check" > /data/local/tmp/chrome-command-line'
  adb shell am set-debug-app --persistent com.android.chrome
}

guardar_diagnostico() {
  adb exec-out screencap -p >"$diagnostico/pantalla-intento-$1.png" || true
  adb logcat -d >"$diagnostico/logcat-intento-$1.txt" || true
}

preparar_emulador
adb install "$apk"

SECONDS=0
resultado="pasó a la primera"
if ! maestro test --no-ansi "$flujos"; then
  guardar_diagnostico 1
  echo "::warning::Maestro necesitó un reintento"
  echo "REINTENTO=1" >> "$GITHUB_ENV"
  # Cada flujo borra el estado de la app al empezar. Falta la red, por si el corte fue en
  # medio de sin-conexion.yaml.
  adb shell cmd connectivity airplane-mode disable
  resultado="**necesitó un reintento** y pasó"
  if ! maestro test --no-ansi "$flujos"; then
    guardar_diagnostico 2
    echo "- Maestro: **falló dos veces** (${SECONDS} s)" >> "$GITHUB_STEP_SUMMARY"
    echo "::error::Maestro falló dos veces."
    exit 1
  fi
fi
echo "- Maestro: $resultado (${SECONDS} s)" >> "$GITHUB_STEP_SUMMARY"
