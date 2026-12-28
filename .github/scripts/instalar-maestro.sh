#!/usr/bin/env bash
# Instala la versión fija de Maestro desde GitHub Releases y comprueba su SHA-256.
set -euo pipefail

zip="$RUNNER_TEMP/maestro.zip"
curl -fsSL --retry 3 -o "$zip" \
  "https://github.com/mobile-dev-inc/maestro/releases/download/cli-$MAESTRO_VERSION/maestro.zip"
echo "$MAESTRO_SHA256  $zip" | sha256sum -c -
unzip -q "$zip" -d "$RUNNER_TEMP"
rm "$zip"
echo "$RUNNER_TEMP/maestro/bin" >> "$GITHUB_PATH"
"$RUNNER_TEMP/maestro/bin/maestro" --version
