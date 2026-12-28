#!/usr/bin/env bash
# Supabase local con las migraciones y el seed del repo web. Corre desde ese repo.
# `supabase start` imprime las claves locales: la salida va a un archivo y solo se muestra,
# sin claves, si falla.
set -euo pipefail

# El seed crea salidas desde "mañana" con la fecha del servidor, en UTC. De 18:00 a 24:00 de
# Costa Rica, UTC ya está en el día siguiente y no quedarían salidas para mañana (las que pide
# asistente.yaml). Se usa la fecha de Costa Rica, solo en esta copia descargada del repo web.
grep -q 'current_date' supabase/seed.sql || {
  echo "::error::El seed del repo web cambió: revisar el ajuste de fecha en iniciar-supabase.sh."
  exit 1
}
sed -i "s/current_date/(now() at time zone 'America\/Costa_Rica')::date/g" supabase/seed.sql

registro="$RUNNER_TEMP/supabase.log"
if ! {
  supabase start -x studio,imgproxy,vector,logflare,edge-runtime,mailpit &&
    supabase db reset
} >"$registro" 2>&1; then
  echo "::error::Supabase local no arrancó o falló la carga de migraciones y seed."
  bash "$(dirname "${BASH_SOURCE[0]}")/ocultar-claves.sh" <"$registro" | tail -n 100
  exit 1
fi
echo "Supabase local listo."
