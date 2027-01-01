#!/usr/bin/env bash
# Enciende el ordenador del agente. Se puede ejecutar las veces que haga falta:
# instala lo que falte (solo la primera vez) y arranca lo que no esté en marcha.
#   boot.sh <contraseña-vnc> <puerto-web> [ancho x alto]
set -euo pipefail
PASS="$1"; PORT="${2:-6080}"; GEOMETRY="${3:-1280x800}"
HERE="$(cd "$(dirname "$0")" && pwd)"
export DISPLAY=:1 HOME="${AGENT_HOME:-$HOME}" LANG=C.UTF-8
STATE="$HOME/.agente"; mkdir -p "$STATE" "$HOME/Documentos" "$HOME/Descargas"
SUDO=""; [ "$(id -u)" = 0 ] || SUDO="sudo"

# Un solo arranque a la vez.
exec 9>"$STATE/boot.lock"; flock 9

if ! command -v Xtigervnc >/dev/null || ! command -v openbox >/dev/null || ! command -v scrot >/dev/null \
   || ! python3 -c 'import websocket' 2>/dev/null; then
  export DEBIAN_FRONTEND=noninteractive
  $SUDO apt-get update -qq
  $SUDO apt-get install -y -qq --no-install-recommends tigervnc-standalone-server tigervnc-tools openbox \
    websockify python3-websocket xdotool scrot imagemagick xsel x11-xserver-utils xterm thunar feh \
    fonts-noto-color-emoji fonts-noto-core fonts-inter curl jq procps file >/dev/null
fi

CHROME="${CHROME_BIN:-$(command -v google-chrome || true)}"
if [ -z "$CHROME" ]; then
  curl -fsSLo "$STATE/chrome.deb" https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb
  $SUDO apt-get install -y -qq "$STATE/chrome.deb" >/dev/null
  rm -f "$STATE/chrome.deb"; CHROME="$(command -v google-chrome)"
fi

up() { pgrep -u "$(id -u)" -f "$1" >/dev/null; }
bg() { setsid nohup "$@" >>"$STATE/log" 2>&1 9>&- </dev/null & }

# La contraseña cambia en cada arranque; el servidor la relee del fichero en cada conexión.
printf '%s' "$PASS" | tigervncpasswd -f >"$STATE/vnc"; chmod 600 "$STATE/vnc"

if ! up "^(/usr/bin/)?Xtigervnc :1"; then
  rm -f /tmp/.X1-lock /tmp/.X11-unix/X1
  bg Xtigervnc :1 -geometry "$GEOMETRY" -depth 24 -FrameRate 60 -CompareFB 2 \
    -SecurityTypes VncAuth -PasswordFile "$STATE/vnc" -rfbport 5901 -localhost=1 \
    -AlwaysShared=1 -AcceptSetDesktopSize=0 -desktop agente
  for _ in $(seq 50); do xset q >/dev/null 2>&1 && break; sleep 0.1; done
  xset s off -dpms 2>/dev/null || true
  feh --no-fehbg --bg-fill "$HERE/fondo.png" 2>/dev/null || xsetroot -solid '#000000'
fi
mkdir -p "$HOME/.config/openbox"; cp "$HERE/openbox.xml" "$HOME/.config/openbox/rc.xml"
up "^openbox" || bg openbox
up "websockify.* $PORT " || bg websockify "$PORT" 127.0.0.1:5901

if ! curl -fs -m 1 http://127.0.0.1:9222/json/version >/dev/null; then
  rm -f "$HOME"/.config/agente-chrome/Singleton*
  FLAGS=(--user-data-dir="$HOME/.config/agente-chrome" --remote-debugging-port=9222 --no-first-run
    --no-default-browser-check --start-maximized --lang=es-ES --force-dark-mode --disable-features=Translate
    --password-store=basic --hide-crash-restore-bubble --disable-dev-shm-usage)
  # El aislamiento de Chrome solo se quita donde el sistema no lo permite.
  if [ "$(id -u)" = 0 ] || ! unshare -U true 2>/dev/null; then FLAGS+=(--no-sandbox --test-type); fi
  # shellcheck disable=SC2086
  bg "$CHROME" "${FLAGS[@]}" ${CHROME_EXTRA:-} "file://$HERE/inicio.html"
  for _ in $(seq 60); do curl -fs -m 1 http://127.0.0.1:9222/json/version >/dev/null && break; sleep 0.2; done
fi
for _ in $(seq 30); do (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null && break; sleep 0.1; done
echo listo
