#!/usr/bin/env bash
# Crea el APK sin Android Studio. Ubuntu: apt install aapt apksigner zipalign dalvik-exchange openjdk-21-jdk-headless
# Uso: CLAVE=/ruta/clave.p12 CLAVE_PASS=… android/compilar.sh salida.apk
# Guarda la clave: Android solo deja actualizar la app con un APK firmado con la misma.
set -euo pipefail
OUT="$(realpath -m "$1")"
cd "$(dirname "$0")"
T="$(mktemp -d)"
JAR="${ANDROID_JAR:-$T/android.jar}"
[ -f "$JAR" ] || curl -fsSLo "$JAR" https://repo1.maven.org/maven2/org/robolectric/android-all/14-robolectric-10818077/android-all-14-robolectric-10818077.jar
mkdir "$T/gen" "$T/clases"
aapt2 compile --dir res -o "$T/res.zip"
aapt2 link -I "$JAR" --manifest AndroidManifest.xml --java "$T/gen" -o "$T/base.apk" "$T/res.zip"
javac -nowarn -Xlint:-options --release 8 -cp "$JAR" -d "$T/clases" java/app/agente/*.java "$T/gen/app/agente/R.java"
dalvik-exchange --dex --min-sdk-version=26 --output="$T/classes.dex" "$T/clases"
zip -qj "$T/base.apk" "$T/classes.dex"
zipalign -p 4 "$T/base.apk" "$T/alineado.apk"
[ -f "$CLAVE" ] || keytool -genkeypair -keystore "$CLAVE" -storetype PKCS12 -storepass "$CLAVE_PASS" -alias agente -keyalg RSA -keysize 3072 -validity 12000 -dname "CN=Agente"
apksigner sign --ks "$CLAVE" --ks-pass env:CLAVE_PASS --min-sdk-version 26 --out "$OUT" "$T/alineado.apk"
apksigner verify --min-sdk-version 26 --print-certs "$OUT" | head -2
echo "Clases en $T/clases"
