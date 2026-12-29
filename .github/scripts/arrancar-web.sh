#!/usr/bin/env bash
# Arranca la web ya compilada en el puerto 3000 y espera a que atienda. Corre desde el repo web.
# Escucha en 0.0.0.0 para que el emulador llegue por 10.0.2.2.
set -euo pipefail
scripts="$(dirname "${BASH_SOURCE[0]}")"
registro="$RUNNER_TEMP/web.log"
tope=120

fallar() {
  echo "::error::$1"
  bash "$scripts/ocultar-claves.sh" <"$registro" | tail -n 50
  exit 1
}

nohup npm run start -- -H 0.0.0.0 -p 3000 >"$registro" 2>&1 &
web=$!

# Consulta una reserva que no existe: si responde bien, andan la web, Supabase y el service role.
SECONDS=0
cuerpo="{\"tokens\":[\"$(printf 'a%.0s' {1..43})\"]}"
until respuesta="$(curl -fsS --max-time 10 -H 'content-type: application/json' \
  -d "$cuerpo" http://127.0.0.1:3000/api/movil/reservas/consultar 2>/dev/null)"; do
  kill -0 "$web" 2>/dev/null || fallar "La web se cerró al arrancar."
  [ "$SECONDS" -lt "$tope" ] || fallar "La web no respondió bien en $tope s."
  sleep 2
done
[ "$respuesta" = '{"reservas":[]}' ] || fallar "La web respondió algo inesperado al consultar reservas."
echo "Web lista en ${SECONDS} s."
