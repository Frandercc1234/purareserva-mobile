# shellcheck shell=bash
# Se usa con `source`, desde el repo web y con Supabase local arriba. Exporta API_URL,
# ANON_KEY y SERVICE_ROLE_KEY solo para el paso que lo llama: nada queda en $GITHUB_ENV.
estado_supabase="$(supabase status -o env 2>/dev/null)" || {
  echo "::error::'supabase status' falló: Supabase local no está arriba."
  exit 1
}
for variable in API_URL ANON_KEY SERVICE_ROLE_KEY; do
  valor="$(sed -nE "s/^$variable=\"?([^\"]*)\"?\$/\1/p" <<<"$estado_supabase")"
  [ -n "$valor" ] || {
    echo "::error::'supabase status -o env' no trae $variable."
    exit 1
  }
  export "$variable=$valor"
done
unset estado_supabase variable valor
echo "::add-mask::$SERVICE_ROLE_KEY"

[[ "$API_URL" =~ ^http://(127\.0\.0\.1|localhost):[0-9]+$ ]] || {
  echo "::error::La API de Supabase no es local. No se sigue."
  exit 1
}
