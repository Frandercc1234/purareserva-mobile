#!/usr/bin/env bash
# Verifica la firma de un APK ya firmado. Sin secretos. Uso: verificar-firma.sh <apk>
set -euo pipefail
apk="$1"
bt="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"
falla() { echo "::error::$1"; exit 1; }

salida="$("$bt/apksigner" verify --verbose --print-certs "$apk")" || falla "apksigner no verifica el APK."
echo "$salida"
grep -q '^Verified using v2 scheme (APK Signature Scheme v2): true' <<<"$salida" ||
  falla "El APK no está firmado con el esquema v2."
if grep -qi 'Android Debug' <<<"$salida"; then
  falla "El APK está firmado con la clave de depuración."
fi
# apksigner 37 imprime una línea por esquema (V2, V3); con un solo certificado todas coinciden.
huella="$(sed -nE 's/^.*certificate SHA-256 digest: *//p' <<<"$salida" | sort -u)"
[[ "$huella" =~ ^[0-9a-f]{64}$ ]] || falla "El APK no tiene exactamente un certificado de firma."
echo "Firma de release verificada. Certificado SHA-256: $huella"
echo "- Certificado de firma (SHA-256): \`$huella\`" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
