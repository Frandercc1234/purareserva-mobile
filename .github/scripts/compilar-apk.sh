#!/usr/bin/env bash
# Compila el APK de e2e y lo deja en apk/app-e2e.apk. Lo firma el keystore de depuración que
# trae prebuild: acá no hay secretos. Corre desde la raíz, con app-e2e.env ya cargado.
set -euo pipefail

npx expo prebuild -p android --no-install

# Solo x86_64, la arquitectura del emulador. Más memoria que la de la plantilla (2 GB), que
# queda corta para lintVital y R8.
cd android
./gradlew :app:assembleRelease --no-daemon \
  -PreactNativeArchitectures=x86_64 \
  -Dorg.gradle.jvmargs="-Xmx4g -XX:MaxMetaspaceSize=1g"
cd ..

mkdir -p apk
cp android/app/build/outputs/apk/release/app-release.apk apk/app-e2e.apk
