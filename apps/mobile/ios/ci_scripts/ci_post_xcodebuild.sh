#!/bin/sh

set -eu

if [ "${CI_XCODEBUILD_ACTION:-}" != "archive" ] \
  || [ "${CI_XCODEBUILD_EXIT_CODE:-0}" != "0" ]; then
  exit 0
fi

SIGNED_EXPORT_PATH=${CI_APP_STORE_SIGNED_APP_PATH:-}
if [ -z "$SIGNED_EXPORT_PATH" ] || [ ! -e "$SIGNED_EXPORT_PATH" ]; then
  echo "error: CI_APP_STORE_SIGNED_APP_PATH is unavailable. Configure the archive action for App Store Connect distribution." >&2
  exit 1
fi

TEMP_ROOT=""
cleanup() {
  if [ -n "$TEMP_ROOT" ] && [ -d "$TEMP_ROOT" ]; then
    rm -rf "$TEMP_ROOT"
  fi
}
trap cleanup EXIT HUP INT TERM

APP_PATH=""
IPA_PATH=""

if [ -f "$SIGNED_EXPORT_PATH" ]; then
  IPA_PATH="$SIGNED_EXPORT_PATH"
elif [ -d "$SIGNED_EXPORT_PATH" ]; then
  IPA_PATH=$(find "$SIGNED_EXPORT_PATH" -maxdepth 1 -type f -name '*.ipa' -print -quit)
  if [ -z "$IPA_PATH" ]; then
    APP_PATH=$(find "$SIGNED_EXPORT_PATH" -type d -name 'GraceCode.app' -print -quit)
  fi
else
  echo "error: the App Store signed export path is neither a file nor a directory: $SIGNED_EXPORT_PATH" >&2
  exit 1
fi

if [ -n "$IPA_PATH" ]; then
  TEMP_ROOT=$(mktemp -d "${TMPDIR:-/tmp}/grace-code-signature.XXXXXX")
  /usr/bin/unzip -q "$IPA_PATH" -d "$TEMP_ROOT"
  APP_PATH=$(find "$TEMP_ROOT/Payload" -maxdepth 1 -type d -name 'GraceCode.app' -print -quit)
fi

EXECUTABLE_NAME=""
if [ -n "$APP_PATH" ] && [ -f "$APP_PATH/Info.plist" ]; then
  EXECUTABLE_NAME=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$APP_PATH/Info.plist")
fi
EXECUTABLE_PATH="$APP_PATH/$EXECUTABLE_NAME"

if [ -z "$APP_PATH" ] || [ ! -d "$APP_PATH" ] || [ ! -f "$EXECUTABLE_PATH" ]; then
  echo "error: GraceCode.app was not found in the App Store signed export at $SIGNED_EXPORT_PATH" >&2
  exit 1
fi

echo "== Grace Code App Store export verification =="
/usr/bin/codesign --verify --deep --strict --verbose=4 "$APP_PATH"

SIGNATURE_DETAILS=$(/usr/bin/codesign --display --verbose=4 "$EXECUTABLE_PATH" 2>&1)
printf '%s\n' "$SIGNATURE_DETAILS" \
  | grep -E '^(Authority|TeamIdentifier|Timestamp|Identifier)=' \
  || true

case "$SIGNATURE_DETAILS" in
  *"Authority=Apple Distribution"*)
    ;;
  *)
    echo "error: exported Grace Code executable is not signed with Apple Distribution." >&2
    exit 1
    ;;
esac

case "$SIGNATURE_DETAILS" in
  *"TeamIdentifier=PCFTD86URW"*)
    ;;
  *)
    echo "error: exported Grace Code executable is signed for an unexpected Apple team." >&2
    exit 1
    ;;
esac

BUNDLE_ID=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$APP_PATH/Info.plist")
if [ "$BUNDLE_ID" != "com.angelelizalde.finanzas" ]; then
  echo "error: exported bundle identifier is $BUNDLE_ID, expected com.angelelizalde.finanzas." >&2
  exit 1
fi

for extension in PlugIns/*.appex; do
  if [ -d "$APP_PATH/$extension" ]; then
    extension_bundle=$(/usr/libexec/PlistBuddy \
      -c 'Print :CFBundleIdentifier' \
      "$APP_PATH/$extension/Info.plist")
    case "$extension_bundle" in
      com.angelelizalde.finanzas.*)
        ;;
      *)
        echo "error: unexpected embedded extension bundle identifier: $extension_bundle" >&2
        exit 1
        ;;
    esac
  fi
done

echo "Grace Code App Store export signature verification passed."
