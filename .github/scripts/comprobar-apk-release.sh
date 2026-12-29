#!/usr/bin/env bash
# Comprueba que el APK de release es el que se quiere publicar. Sin secretos.
# Uso: comprobar-apk-release.sh <apk>   (con app-release.env ya cargado)
set -euo pipefail
apk="$1"
bt="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"
falla() { echo "::error::$1"; exit 1; }

# 1. Los tres ABI con sus bibliotecas nativas.
listado="$(unzip -Z1 "$apk")"
for abi in arm64-v8a armeabi-v7a x86_64; do
  grep -q "^lib/$abi/.*\.so$" <<<"$listado" || falla "El APK no trae bibliotecas para $abi."
done

# 2. No permite HTTP sin cifrar: ni el atributo en el manifiesto ni una config de red propia.
manifiesto="$("$bt/aapt2" dump xmltree --file AndroidManifest.xml "$apk")"
if grep -i 'usesCleartextTraffic' <<<"$manifiesto" | grep -qiE '0xffffffff|true'; then
  falla "El manifiesto permite HTTP sin cifrar (usesCleartextTraffic)."
fi
if grep -qi 'networkSecurityConfig' <<<"$manifiesto"; then
  falla "El manifiesto trae una networkSecurityConfig que no se esperaba."
fi

# 3. El código lleva las direcciones de producción y ninguna local.
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
unzip -q "$apk" 'assets/index.android.bundle' -d "$tmp" || falla "No se encontró assets/index.android.bundle."
bundle="$tmp/assets/index.android.bundle"
# Solo las direcciones locales de este proyecto: 'localhost' a secas aparece en dependencias
# (auth-js, fuentes) y no es una dirección que la app use.
for ajeno in '10.0.2.2' 'localhost:54321' 'localhost:3000' '127.0.0.1:'; do
  if grep -aqF "$ajeno" "$bundle"; then falla "El código del APK menciona $ajeno."; fi
done
for valor in "$EXPO_PUBLIC_SUPABASE_URL" "$EXPO_PUBLIC_SITIO_URL"; do
  [[ "$valor" == https://* ]] || falla "Una variable pública de app-release.env no es https."
  grep -aqF "$valor" "$bundle" || falla "El código del APK no lleva $valor."
done

bytes="$(stat -c %s "$apk")"
echo "APK correcto: $(( bytes / 1048576 )) MiB ($bytes bytes), ABI arm64-v8a, armeabi-v7a y x86_64, sin HTTP sin cifrar."
{
  echo "- Tamaño del APK: $(( bytes / 1048576 )) MiB ($bytes bytes)"
  echo "- ABI: arm64-v8a, armeabi-v7a, x86_64"
  echo "- Sin HTTP sin cifrar y sin las direcciones locales del proyecto (10.0.2.2, localhost:54321/3000) en el código"
} >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
