#!/usr/bin/env bash
# Pasa un archivo .env sin secretos a los pasos siguientes. Uso: cargar-env.sh <archivo>
set -euo pipefail
grep -E '^[A-Z_0-9]+=' "$1" >> "$GITHUB_ENV"
