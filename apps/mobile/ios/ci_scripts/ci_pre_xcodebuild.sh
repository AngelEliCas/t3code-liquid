#!/bin/sh

set -eu

# Xcode Cloud only publishes TestFlight builds from the Archive action.
if [ "${CI_XCODEBUILD_ACTION:-}" != "archive" ]; then
  exit 0
fi

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
IOS_DIR=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)
WORKSPACE_PATH="$IOS_DIR/GraceCode.xcworkspace"
SCHEME=${CI_XCODE_SCHEME:-GraceCode}
BUNDLE_ID='com.angelelizalde.finanzas'
TEAM_ID='PCFTD86URW'
DEPLOYMENT_TARGET='18.0'

if [ ! -d "$WORKSPACE_PATH" ]; then
  echo "error: $WORKSPACE_PATH is missing. ci_post_clone.sh must run first." >&2
  exit 1
fi

if [ -f "$IOS_DIR/.xcode.env.local" ]; then
  # shellcheck disable=SC1091
  . "$IOS_DIR/.xcode.env.local"
fi

cd "$IOS_DIR"

if [ -n "${CI_BUILD_NUMBER:-}" ]; then
  xcrun agvtool new-version -all "$CI_BUILD_NUMBER" >/dev/null
fi

if [ -n "${T3CODE_MOBILE_VERSION:-}" ]; then
  xcrun agvtool new-marketing-version "$T3CODE_MOBILE_VERSION" >/dev/null
fi

BUILD_SETTINGS=$(xcodebuild \
  -workspace "$WORKSPACE_PATH" \
  -scheme "$SCHEME" \
  -configuration Release \
  -sdk iphoneos \
  -showBuildSettings)

require_setting() {
  key=$1
  expected=$2

  if ! printf '%s\n' "$BUILD_SETTINGS" \
    | grep -Eq "^[[:space:]]*${key}[[:space:]]*=[[:space:]]*${expected}[[:space:]]*$"; then
    echo "error: Grace Code Release preflight expected ${key}=${expected}" >&2
    printf '%s\n' "$BUILD_SETTINGS" \
      | grep -E "^[[:space:]]*(${key}|CONFIGURATION|SDKROOT|PRODUCT_BUNDLE_IDENTIFIER|DEVELOPMENT_TEAM|CODE_SIGN_STYLE|IPHONEOS_DEPLOYMENT_TARGET|MARKETING_VERSION|CURRENT_PROJECT_VERSION)[[:space:]]*=" \
      >&2 || true
    exit 1
  fi
}

require_setting CONFIGURATION Release
require_setting SDKROOT 'iphoneos([0-9.]*)'
require_setting PRODUCT_BUNDLE_IDENTIFIER "$BUNDLE_ID"
require_setting DEVELOPMENT_TEAM "$TEAM_ID"
require_setting IPHONEOS_DEPLOYMENT_TARGET "$DEPLOYMENT_TARGET"

if [ ! -d "$IOS_DIR/Pods/Pods.xcodeproj" ]; then
  echo "error: Pods are missing. ci_post_clone.sh must run pod install before the archive." >&2
  exit 1
fi

echo "== Grace Code Xcode Cloud archive preflight =="
echo "Workspace: $WORKSPACE_PATH"
echo "Scheme: $SCHEME"
echo "Bundle ID: $BUNDLE_ID"
echo "Team: $TEAM_ID"
echo "Source revision: ${CI_COMMIT:-unknown}"
echo "Preflight passed."
