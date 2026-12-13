#!/bin/sh

set -eu

# Xcode Cloud clones the repository into a fresh macOS machine. Install the JS
# toolchain at a pinned version, install the pnpm workspace, and let CocoaPods
# generate the Pods project that GraceCode.xcworkspace references.
NODE_VERSION="24.24.0"
PNPM_VERSION="12.26.0"

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
IOS_DIR=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)
REPO_ROOT=$(CDPATH= cd -- "$IOS_DIR/../../.." && pwd)
TOOLCHAIN_ROOT="${TMPDIR:-/tmp}/grace-code-toolchain"
case "$(uname -m)" in
  arm64) NODE_ARCH="arm64" ;;
  x86_64) NODE_ARCH="x64" ;;
  *)
    echo "error: unsupported macOS architecture: $(uname -m)" >&2
    exit 1
    ;;
esac
NODE_DIR="$TOOLCHAIN_ROOT/node-v$NODE_VERSION-darwin-$NODE_ARCH"
EXPECTED_BUNDLE_ID="com.angelelizalde.finanzas"

export LANG=en_US.UTF-8
export LC_ALL=en_US.UTF-8
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=4096}"

echo "== Grace Code Xcode Cloud bootstrap =="
echo "Repository: $REPO_ROOT"
echo "iOS project: $IOS_DIR"
echo "Node: $NODE_VERSION"
echo "pnpm: $PNPM_VERSION"

install_node() {
  if [ -x "$NODE_DIR/bin/node" ]; then
    return
  fi

  archive="node-v$NODE_VERSION-darwin-$NODE_ARCH.tar.gz"
  mkdir -p "$TOOLCHAIN_ROOT"

  echo "Downloading $archive"
  curl --fail --silent --show-error --location \
    "https://nodejs.org/dist/v$NODE_VERSION/$archive" \
    --output "$TOOLCHAIN_ROOT/$archive"
  curl --fail --silent --show-error --location \
    "https://nodejs.org/dist/v$NODE_VERSION/SHASUMS256.txt" \
    --output "$TOOLCHAIN_ROOT/SHASUMS256.txt"

  expected=$(grep " $archive\$" "$TOOLCHAIN_ROOT/SHASUMS256.txt" | awk '{print $1}')
  actual=$(shasum -a 256 "$TOOLCHAIN_ROOT/$archive" | awk '{print $1}')
  if [ -z "$expected" ] || [ "$expected" != "$actual" ]; then
    echo "error: Node.js archive checksum mismatch." >&2
    exit 1
  fi

  tar -xzf "$TOOLCHAIN_ROOT/$archive" -C "$TOOLCHAIN_ROOT"
  rm -f "$TOOLCHAIN_ROOT/$archive" "$TOOLCHAIN_ROOT/SHASUMS256.txt"
}

install_pnpm() {
  if command -v corepack >/dev/null 2>&1; then
    corepack enable
    corepack prepare "pnpm@$PNPM_VERSION" --activate
    return
  fi

  npm install --global --prefix "$TOOLCHAIN_ROOT/npm-global" "pnpm@$PNPM_VERSION"
  PATH="$TOOLCHAIN_ROOT/npm-global/bin:$PATH"
  export PATH
}

install_node
export PATH="$NODE_DIR/bin:$PATH"
install_pnpm

node --version
pnpm --version

cd "$REPO_ROOT"
pnpm install --frozen-lockfile

# Expo's bundle and expo-updates build phases read NODE_BINARY from this file.
# Committing it is not possible because the path only exists inside CI.
cat > "$IOS_DIR/.xcode.env.local" <<EOF
export NODE_BINARY="$(command -v node)"
export APP_VARIANT="production"
export T3CODE_MOBILE_VERSION="${T3CODE_MOBILE_VERSION:-3.0.0}"
export EXPO_NO_GIT_STATUS="1"
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=4096}"
EOF

cd "$IOS_DIR"
if ! command -v pod >/dev/null 2>&1; then
  echo "error: CocoaPods is not available in the Xcode Cloud image." >&2
  exit 1
fi
pod install --verbose

test -f "$IOS_DIR/Pods/Manifest.lock"
test -d "$IOS_DIR/GraceCode.xcworkspace"

grep -q "PRODUCT_BUNDLE_IDENTIFIER = \"$EXPECTED_BUNDLE_ID\";" \
  "$IOS_DIR/GraceCode.xcodeproj/project.pbxproj"

echo "== Grace Code Xcode Cloud dependencies ready =="
