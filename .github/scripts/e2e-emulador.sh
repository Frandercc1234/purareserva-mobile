#!/usr/bin/env bash
# Corre dentro de android-emulator-runner, con el emulador ya encendido.
# Uso: e2e-emulador.sh <apk> <carpeta de flujos>
set -euo pipefail
apk="$1"
flujos="$2"
diagnostico="$RUNNER_TEMP/diagnostico"
mkdir -p "$diagnostico"

preparar_emulador() {
  adb shell wm dismiss-keyguard
  adb shell svc power stayon true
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
