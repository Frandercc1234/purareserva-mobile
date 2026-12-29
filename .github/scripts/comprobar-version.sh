#!/usr/bin/env bash
# Lee la versión de app.config.ts y, si el workflow corre por una etiqueta, exige que coincida.
# Escribe version= en $GITHUB_OUTPUT. Corre desde la raíz, con npm ci hecho.
set -euo pipefail

config="$(APP_VARIANT=produccion npx --no-install expo config --type public --json)"
version="$(node -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).version' <<<"$config")"
codigo="$(node -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).android.versionCode' <<<"$config")"

[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || {
  echo "::error::version de app.config.ts ('$version') no tiene el formato X.Y.Z."
  exit 1
}
[[ "$codigo" =~ ^[1-9][0-9]*$ ]] || {
  echo "::error::android.versionCode de app.config.ts ('$codigo') tiene que ser un entero mayor que 0."
  exit 1
}

if [ "${GITHUB_REF_TYPE:-}" = tag ] && [ "$GITHUB_REF_NAME" != "v$version" ]; then
  echo "::error::La etiqueta $GITHUB_REF_NAME no coincide con version de app.config.ts (v$version)."
  exit 1
fi

echo "version=$version" >> "$GITHUB_OUTPUT"
echo "Versión $version, versionCode $codigo."
