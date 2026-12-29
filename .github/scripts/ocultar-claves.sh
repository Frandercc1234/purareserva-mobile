#!/usr/bin/env bash
# Filtro (stdin a stdout) para registros que se muestran o se suben como artefacto. GitHub
# oculta los secretos en su consola, pero no dentro de los artefactos, y Stripe repite el
# final de la clave en sus errores.
sed -E \
  -e 's/(sk|rk|pk)_(test|live)_[A-Za-z0-9_*]*/\1_\2_[oculta]/g' \
  -e 's/(whsec|sb_secret|sb_publishable|re)_[A-Za-z0-9_*-]{8,}/\1_[oculta]/g' \
  -e 's/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/[jwt oculto]/g'
