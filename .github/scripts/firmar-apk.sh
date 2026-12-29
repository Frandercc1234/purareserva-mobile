#!/usr/bin/env bash
# Firma el APK con el keystore de release. ÚNICO paso con secretos. Uso:
#   firmar-apk.sh <apk sin firma de release> <apk firmado>
# Variables (solo las pone el paso que llama a este script): ANDROID_KEYSTORE_BASE64,
# ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD. El keystore es PKCS12:
# las dos contraseñas son iguales. Nunca `set -x`, nunca imprimir las variables.
set -euo pipefail
entrada="$1"
salida="$2"

for v in ANDROID_KEYSTORE_BASE64 ANDROID_KEYSTORE_PASSWORD ANDROID_KEY_ALIAS ANDROID_KEY_PASSWORD; do
  [ -n "${!v:-}" ] || { echo "::error::Falta el secreto $v."; exit 1; }
done

ks="$RUNNER_TEMP/release-keystore.p12"
alineado="$RUNNER_TEMP/alineado.apk"
limpiar() { rm -f "$ks" "$alineado"; }
trap limpiar EXIT
umask 077
printf '%s' "$ANDROID_KEYSTORE_BASE64" | base64 -d > "$ks"

bt="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"
"$bt/zipalign" -p -f 4 "$entrada" "$alineado"
"$bt/apksigner" sign \
  --ks "$ks" --ks-key-alias "$ANDROID_KEY_ALIAS" \
  --ks-pass env:ANDROID_KEYSTORE_PASSWORD --key-pass env:ANDROID_KEY_PASSWORD \
  --out "$salida" "$alineado"

# El certificado que quedó en el APK tiene que ser el del keystore.
del_keystore="$(keytool -list -keystore "$ks" -alias "$ANDROID_KEY_ALIAS" \
  -storepass:env ANDROID_KEYSTORE_PASSWORD |
  sed -n 's/.*SHA-256): *//p' | tr -d ':' | tr 'A-F' 'a-f')"
del_apk="$("$bt/apksigner" verify --print-certs "$salida" |
  sed -nE 's/^.*certificate SHA-256 digest: *//p' | sort -u)"
[[ "$del_keystore" =~ ^[0-9a-f]{64}$ && "$del_keystore" == "$del_apk" ]] || {
  echo "::error::El certificado del APK no coincide con el del keystore."
  exit 1
}
echo "APK firmado. Certificado SHA-256: $del_apk"
