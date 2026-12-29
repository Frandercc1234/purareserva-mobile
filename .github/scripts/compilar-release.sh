#!/usr/bin/env bash
# Compila el APK de release (sin firma propia todavía) y lo deja en apk/app-release.apk.
# NO recibe secretos: el paso de firma es otro (firmar-apk.sh). Corre desde la raíz, con
# app-release.env ya cargado. Sin cachés de Gradle ni de otros workflows.
set -euo pipefail

npx expo prebuild -p android --no-install --clean

# Los tres ABI: arm64-v8a (casi todos los teléfonos), armeabi-v7a (teléfonos viejos de 32 bits)
# y x86_64 (el emulador). Un solo APK que instala en todos.
cd android
./gradlew :app:assembleRelease --no-daemon \
  -PreactNativeArchitectures=arm64-v8a,armeabi-v7a,x86_64 \
  -Dorg.gradle.jvmargs="-Xmx4g -XX:MaxMetaspaceSize=1g"
cd ..

mkdir -p apk
cp android/app/build/outputs/apk/release/app-release.apk apk/app-release.apk
