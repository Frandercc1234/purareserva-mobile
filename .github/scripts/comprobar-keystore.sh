#!/usr/bin/env bash
# Comprueba, antes de compilar, que el keystore de release abre con su contraseña y tiene el
# alias. Falla rápido y con un mensaje claro. Nunca imprime los valores: solo dice qué falló.
# Recibe los secretos por variables de entorno (solo las pone el paso que lo llama).
set -euo pipefail

falla() { echo "::error::$1"; exit 1; }

for v in ANDROID_KEYSTORE_BASE64 ANDROID_KEYSTORE_PASSWORD ANDROID_KEY_ALIAS ANDROID_KEY_PASSWORD; do
  [ -n "${!v:-}" ] || falla "Falta el secreto $v."
done
[ "$ANDROID_KEYSTORE_PASSWORD" = "$ANDROID_KEY_PASSWORD" ] ||
  falla "ANDROID_KEYSTORE_PASSWORD y ANDROID_KEY_PASSWORD deben ser iguales: el keystore es PKCS12."

ks="$RUNNER_TEMP/comprobar-keystore.p12"
trap 'rm -f "$ks"' EXIT
umask 077
printf '%s' "$ANDROID_KEYSTORE_BASE64" | base64 -d > "$ks" 2>/dev/null ||
  falla "ANDROID_KEYSTORE_BASE64 no es base64 válido."
[ -s "$ks" ] || falla "ANDROID_KEYSTORE_BASE64 está vacío después de decodificarlo."

# La salida de keytool puede traer el nombre del alias: no se muestra.
salida="$(keytool -list -keystore "$ks" -storepass:env ANDROID_KEYSTORE_PASSWORD 2>&1)" || {
  if grep -qiE 'password was incorrect|keystore was tampered' <<<"$salida"; then
    falla "La contraseña (ANDROID_KEYSTORE_PASSWORD) no abre el keystore."
  fi
  falla "keytool no pudo abrir el keystore: el archivo en ANDROID_KEYSTORE_BASE64 no parece un keystore."
}
grep -qi 'Keystore type: PKCS12' <<<"$salida" || falla "El keystore no es PKCS12."

keytool -list -keystore "$ks" -alias "$ANDROID_KEY_ALIAS" \
  -storepass:env ANDROID_KEYSTORE_PASSWORD >/dev/null 2>&1 ||
  falla "El alias de ANDROID_KEY_ALIAS no existe en el keystore."

echo "Keystore de release: abre con la contraseña y tiene el alias."
