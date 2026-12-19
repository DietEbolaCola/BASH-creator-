#!/usr/bin/env bash
# Rebuild the debug-signed Android APK from this repo.
# Needs Node.js 24 (Capacitor CLI), JDK 21, and an Android SDK with platform 37.
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ -x "${HOME}/node24/bin/node" ]]; then
  export PATH="${HOME}/node24/bin:${PATH}"
fi

if ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 24 ? 0 : 1)'; then
  echo "Node.js 24 or newer is required (this is $(node -v))." >&2
  exit 1
fi

if [[ -z "${JAVA_HOME:-}" ]]; then
  JAVA_HOME="$(dirname "$(dirname "$(readlink -f "$(command -v java)")")")"
  export JAVA_HOME
fi
if [[ -z "${ANDROID_HOME:-}" && -d "${HOME}/android-sdk" ]]; then
  export ANDROID_HOME="${HOME}/android-sdk"
fi
if [[ -z "${ANDROID_HOME:-}" || ! -d "${ANDROID_HOME}" ]]; then
  echo "ANDROID_HOME is not set to an Android SDK." >&2
  exit 1
fi
export ANDROID_SDK_ROOT="${ANDROID_HOME}"
if [[ -d "${ANDROID_HOME}/platforms/android-37.0" && ! -e "${ANDROID_HOME}/platforms/android-37" ]]; then
  ln -s android-37.0 "${ANDROID_HOME}/platforms/android-37"
fi

echo "Checking the app source for runtime network calls..."
hits="$(grep -RInE 'fetch\(|XMLHttpRequest|new WebSocket' src --include='*.ts' --include='*.tsx' || true)"
extra="$(printf '%s\n' "$hits" | grep -vE '^src/auth/unlock.ts:|^src/portrait/fetch.ts:|^src/auth/networkBoundary.test.ts:' || true)"
if [[ -n "${extra//[[:space:]]/}" ]]; then
  printf '%s\n' "$extra"
  echo "Refusing to build: a runtime network call is in src." >&2
  echo "Allowed calls are the hosted password check and the optional portrait wiki lookup." >&2
  exit 1
fi

npm test
npm run build
VERSION="$(node -p "require('./package.json').version")"

if [[ ! -d android ]]; then
  npx cap add android
fi
npx cap sync android

# Debug builds use the SDK's debug keystore (~/.android/debug.keystore).
# It is created on first build and is not committed.
cd android
chmod +x ./gradlew
./gradlew assembleDebug --no-daemon --max-workers=2

APK="app/build/outputs/apk/debug/app-debug.apk"
test -f "${APK}"
echo "Built ${APK}"

if [[ -d /opt/cursor/artifacts ]]; then
  cp "${APK}" "/opt/cursor/artifacts/bash-creator-v${VERSION}.apk"
  echo "Copied /opt/cursor/artifacts/bash-creator-v${VERSION}.apk"
  rm -f "/opt/cursor/artifacts/bash-creator-pwa-v${VERSION}.zip"
  (cd ../dist && zip -r -X "/opt/cursor/artifacts/bash-creator-pwa-v${VERSION}.zip" .)
  echo "Zipped /opt/cursor/artifacts/bash-creator-pwa-v${VERSION}.zip"
fi
