#!/usr/bin/env bash
# Installs or updates the Adventskalender in the current directory.
#   curl -fsSL https://raw.githubusercontent.com/ralf31337/adventskalender/main/install.sh | bash
set -euo pipefail

DEFAULT_GH_OWNER="ralf31337"

info() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31mFehler:\033[0m %s\n' "$*" >&2; exit 1; }

command -v docker >/dev/null 2>&1 || fail "docker ist nicht installiert."
docker compose version >/dev/null 2>&1 || fail "docker compose (v2) ist nicht verfügbar."

INSTALL_DIR="$(pwd)"
info "Installiere nach ${INSTALL_DIR}"

if [ -f .env ]; then
  info ".env vorhanden – wird beibehalten"
  ENV_OWNER="$(sed -n 's/^GH_OWNER=//p' .env | tail -n1)"
  GH_OWNER="${GH_OWNER:-${ENV_OWNER:-$DEFAULT_GH_OWNER}}"
else
  GH_OWNER="${GH_OWNER:-$DEFAULT_GH_OWNER}"
  info "Erzeuge .env"
  cat > .env <<EOF
GH_OWNER=${GH_OWNER}
PORT=3024
# Use 127.0.0.1 to allow only local access (e.g. reverse proxy on the same host)
BIND_ADDRESS=0.0.0.0
# URL prefix when served below a path, e.g. https://example.com/adventskalender
# BASE_PATH=/adventskalender
TZ=Europe/Berlin
# FAKE_DATE=2026-12-10
EOF
fi
mkdir -p data

info "Schreibe docker-compose.yml"
cat > docker-compose.yml <<'EOF'
services:
  adventskalender:
    image: ghcr.io/${GH_OWNER:?GH_OWNER must be set}/adventskalender:latest
    container_name: adventskalender
    restart: unless-stopped
    env_file: .env
    environment:
      PORT: 3024
      DATA_DIR: /data
    ports:
      - "${BIND_ADDRESS:-0.0.0.0}:${PORT:-3024}:3024"
    volumes:
      - ./data:/data
    extra_hosts:
      - "host.docker.internal:host-gateway"
EOF

info "Lade aktuelles Image"
docker compose pull

info "Starte Container"
docker compose up -d --remove-orphans

PORT_VALUE="$(sed -n 's/^PORT=//p' .env | tail -n1)"
PORT_VALUE="${PORT_VALUE:-3024}"
BIND_VALUE="$(sed -n 's/^BIND_ADDRESS=//p' .env | tail -n1)"
HOST_VALUE="127.0.0.1"
if [ "${BIND_VALUE:-0.0.0.0}" = "0.0.0.0" ]; then
  HOST_VALUE="$(hostname -I 2>/dev/null | awk '{print $1}')"
  HOST_VALUE="${HOST_VALUE:-127.0.0.1}"
fi

info "Fertig! Der Kalender läuft unter http://${HOST_VALUE}:${PORT_VALUE}"
if [ ! -f data/admin.json ]; then
  info "Wichtig: Öffne jetzt http://${HOST_VALUE}:${PORT_VALUE}/admin und lege das Admin-Passwort fest."
fi
