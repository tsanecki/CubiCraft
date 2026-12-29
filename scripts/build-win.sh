#!/usr/bin/env bash
set -euo pipefail

# Build Windows x64 on a Linux x86-64 host without changing the host's node_modules.
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
cd "$root"

if [[ $(uname -s) != Linux || $(uname -m) != x86_64 ]]; then
  echo 'Run this script on Linux x86-64.' >&2
  exit 1
fi

target=nsis
if [[ $# -eq 1 && $1 == --dir ]]; then
  target=dir  # Verify the unpacked Windows payload without running NSIS/Wine.
elif [[ $# -ne 0 ]]; then
  echo 'Usage: npm run dist:win [-- --dir]' >&2
  exit 1
fi

if [[ $target == nsis ]] && ! command -v wine >/dev/null; then
  echo 'Wine (including 32-bit Windows support) is required to build NSIS on Linux. See docs/build.md.' >&2
  exit 1
fi

builder="$root/node_modules/electron-builder/cli.js"
if [[ ! -f $builder ]]; then
  echo 'Run npm ci in the project root first.' >&2
  exit 1
fi

# Reuse the Electron version pinned in the lockfile rather than resolving a new version.
electron_version=$(node -p 'require("./package-lock.json").packages["node_modules/electron"].version')
work=$(mktemp -d "$root/.build-win.XXXXXXXX")
stage="$work/project"
cleanup() {
  # Let Wine finish writing the temporary registry before removing it.
  if [[ ${WINEPREFIX:-} == "$work/wine" ]] && command -v wineserver >/dev/null; then
    wineserver -w || true
  fi
  rm -rf -- "$work"
}
trap cleanup EXIT

runner=()
if [[ $target == nsis ]]; then
  if [[ -z ${DISPLAY:-} ]] && command -v xvfb-run >/dev/null; then
    runner=(xvfb-run -a)
  fi
  # NSIS runs a 32-bit helper even for x64. Keep it independent of ~/.wine.
  if [[ -z ${ELECTRON_BUILDER_WINE_TOOLSET_DIR:-} ]]; then
    export WINEPREFIX="$work/wine"
    unset WINEARCH
    if ! "${runner[@]}" wine 'C:\windows\syswow64\cmd.exe' /c ver; then
      echo 'Wine failed to run a 32-bit program in a fresh prefix.' >&2
      echo 'On Ubuntu 22.04/24.04 check wine32:i386 and wine64 (docs/build.md).' >&2
      exit 1
    fi
  fi
fi

mkdir -p "$stage/scripts"
cp -- package.json package-lock.json electron-builder.yml LICENSE "$stage/"
cp -- scripts/verify-package.cjs "$stage/scripts/"
cp -a -- src "$stage/"

cd "$stage"
# All current runtime dependencies are JS/WASM or prebuilt Node-API binaries.
# Never run Windows install scripts on the Linux host and never overwrite Linux deps.
npm ci --omit=dev --include=optional --os=win32 --cpu=x64 --ignore-scripts

# electron-builder reads the Windows-only production tree from the staging project.
# It downloads the Windows Electron runtime and Linux-hosted NSIS tools itself.
export USE_SYSTEM_WINE=true
export CSC_IDENTITY_AUTO_DISCOVERY=false
args=("$builder" --projectDir "$stage" --win "$target" --x64 --publish never
  "--config.electronVersion=$electron_version" "--config.directories.output=$root/dist")
"${runner[@]}" node "${args[@]}"
