#!/usr/bin/env bash
set -euo pipefail

directory=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
environment=${CARE_MCH_ENV_FILE:-/etc/care-mch-center/production.env}

initialize() {
  if [[ -f "$environment" ]]; then
    return
  fi

  local parent
  parent=$(dirname -- "$environment")
  if [[ ! -d "$parent" ]]; then install -d -m 0700 "$parent"; fi
  local password jwt setup
  password=$(openssl rand -hex 32)
  jwt=$(openssl rand -hex 32)
  setup=$(openssl rand -hex 32)
  (
    umask 077
    set -o noclobber
    printf 'POSTGRES_PASSWORD=%s\nDATABASE_URL=postgresql://caremch:%s@db:5432/caremch\nJWT_SECRET=%s\nADMIN_SETUP_TOKEN=%s\n' \
      "$password" "$password" "$jwt" "$setup" > "$environment"
  )
}

compose() {
  docker compose --env-file "$environment" -f "$directory/compose.yaml" "$@"
}

verify() {
  local domain response
  for domain in www.caremch.com caremch.com; do
    if ! response=$(curl --fail --silent --show-error --location --max-time 12 \
      --retry 12 --retry-all-errors --retry-delay 5 "https://$domain/api/health"); then
      printf 'HTTPS health check failed for %s. Check public DNS, ports 80/443 and the Caddy logs.\n' "$domain" >&2
      return 1
    fi
    if [[ "$response" != '{"status":"ok"}' ]]; then
      printf 'Unexpected health response from %s.\n' "$domain" >&2
      return 1
    fi
    printf 'https://%s/api/health %s\n' "$domain" "$response"
  done
}

case "${1:-}" in
  up)
    initialize
    compose config --quiet
    compose up -d --build --wait --wait-timeout 180
    compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
    verify
    ;;
  verify)
    verify
    ;;
  status)
    compose ps
    ;;
  logs)
    compose logs --tail=100 app db caddy
    ;;
  setup-code)
    compose exec -T app printenv ADMIN_SETUP_TOKEN
    ;;
  backup)
    compose exec -T db pg_dump -U caremch -d caremch -Fc
    ;;
  *)
    printf 'Usage: %s {up|verify|status|logs|setup-code|backup}\n' "$0" >&2
    exit 2
    ;;
esac
