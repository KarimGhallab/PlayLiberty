#!/usr/bin/env bash
# Runs the web e2e stack in the official Playwright image, which carries the
# Ubuntu libraries WebKit needs and that nix-ld cannot provide. Extra arguments
# go to `playwright test`; `--parallel` runs four instances instead of one.
set -euo pipefail

script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
root=$(cd -- "$script_dir/../../.." && pwd)
cd "$root"

command -v podman >/dev/null || {
  echo "podman is required; enable virtualisation.podman in the NixOS configuration." >&2
  exit 1
}

playwright_version=$(node -p "require('./e2e/web/node_modules/@playwright/test/package.json').version")
pnpm_version=$(node -p "require('./package.json').packageManager.replace(/^pnpm@/, '')")
image="mcr.microsoft.com/playwright:v${playwright_version}-noble"

instances=${E2E_INSTANCES:-}
test_args=()
for argument in "$@"; do
  case "$argument" in
    --parallel) instances=4 ;;
    *) test_args+=("$argument") ;;
  esac
done

if [[ -n $instances ]]; then
  export E2E_INSTANCES=$instances
fi

# Sources are recopied every run so deleted files and generated stacks cannot
# outlive the host tree. The named volume keeps node_modules and the pnpm store
# between runs; the host e2e directory receives the failure artifacts.
exec podman run --rm --ipc=host \
  --volume "$root":/src:ro \
  --volume "$root/e2e/web":/artifacts \
  --volume playliberty-e2e-work:/work \
  --volume playliberty-e2e-npm-cache:/root/.npm \
  --env PNPM_VERSION="$pnpm_version" \
  --env HUSKY=0 \
  --env E2E_BROWSER \
  --env E2E_INSTANCES \
  --workdir /work \
  "$image" \
  bash -c '
    set -euo pipefail
    npm install -g "pnpm@$PNPM_VERSION" --silent --no-audit --no-fund
    find /work -mindepth 1 -maxdepth 1 ! -name node_modules ! -name .pnpm-store -exec rm -rf {} +
    tar -C /src \
      --exclude=./.git \
      --exclude=./node_modules \
      --exclude=*node_modules \
      --exclude=*dist \
      --exclude=*dist-e2e \
      --exclude=*.tsbuildinfo \
      --exclude=*test-results \
      --exclude=*/.data \
      --exclude=*/.media \
      --exclude=*/.scenario \
      --exclude=*/.expo \
      -cf - . | tar -C /work -xf -
    pnpm install --frozen-lockfile --store-dir=/work/.pnpm-store
    pnpm run build
    pnpm --filter @playliberty/server run build:e2e
    status=0
    pnpm --filter @playliberty/e2e-web exec playwright test "$@" || status=$?
    cp -a /work/e2e/web/test-results /artifacts/ 2>/dev/null || true
    exit "$status"
  ' playwright "${test_args[@]}"
