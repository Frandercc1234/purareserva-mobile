#!/usr/bin/env bash
# Escribe en $GITHUB_OUTPUT la huella nativa y la clave de la caché del APK.
# El APK de release lleva el JS adentro: la huella nativa sola daría por bueno código viejo.
# Corre desde la raíz del repo, antes de `expo prebuild` y con app-e2e.env ya cargado.
set -euo pipefail

huella="$(npx --no-install fingerprint fingerprint:generate --platform android |
  node -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).hash')"
[[ "$huella" =~ ^[0-9a-f]{40}$ ]] || {
  echo "::error::No se pudo calcular la huella nativa con @expo/fingerprint."
  exit 1
}

# Todo lo que entra en el bundle, más los scripts que definen cómo se compila el APK.
# `git ls-files -s` da el hash del contenido y la ruta de cada archivo versionado;
# --error-unmatch corta si alguna de estas rutas deja de existir.
archivos="$(git ls-files -s --error-unmatch -- \
  app src assets \
  package.json package-lock.json app.config.ts tsconfig.json \
  metro.config.js metro.babel-transformer.js babel.config.js \
  tailwind.config.js global.css \
  .github/scripts/compilar-apk.sh)"

publicas="$(env | grep -E '^(APP_VARIANT|EXPO_PUBLIC_[A-Z_]+)=' | LC_ALL=C sort)"
[ "$(wc -l <<<"$publicas")" -eq 4 ] || {
  echo "::error::Faltan variables de .github/scripts/app-e2e.env."
  exit 1
}

: "${JAVA_VERSION:?Falta JAVA_VERSION (se define en el workflow)}"

contenido="$(printf '%s\n%s\njava=%s\n' "$archivos" "$publicas" "$JAVA_VERSION" | sha256sum | cut -d' ' -f1)"

{
  echo "huella=$huella"
  echo "clave=apk-e2e-$huella-$contenido"
} >> "$GITHUB_OUTPUT"
echo "Huella nativa: $huella"
echo "Hash del contenido: $contenido"
