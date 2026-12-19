#!/bin/bash
# Bootstrap only uv here. It supplies Python for the shared native installer.
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if [[ "$(uname -s)" != Darwin ]]; then
  echo "Use setup.sh on macOS or setup.cmd on Windows." >&2
  exit 1
fi
uv_path="$(command -v uv || true)"
if [[ -z "$uv_path" ]]; then
  uv_path="$HOME/.local/share/researchvault/uv-0.14.0/uv"
  if [[ ! -x "$uv_path" ]]; then
    if [[ "$(sysctl -in hw.optional.arm64)" == 1 ]]; then
      target=aarch64-apple-darwin
      digest=9f29a3f22aff771cb5695eb5e3f77e359177e6d09ea0278b0aa3928ec6b63fb1
    else
      target=x86_64-apple-darwin
      digest=07fdb9ee2c47f75a690aa112499a47795d16f4d4c6003e1fb039d129a7f75f45
    fi
    work="$(mktemp -d)"
    echo "Downloading uv for $target..."
    curl -fLsS --retry 3 -o "$work/uv.tar.gz" "https://github.com/astral-sh/uv/releases/download/0.14.0/uv-$target.tar.gz"
    echo "$digest  $work/uv.tar.gz" | shasum -a 256 -c -
    tar -xzf "$work/uv.tar.gz" -C "$work" "uv-$target/uv"
    mkdir -p "$(dirname "$uv_path")"
    install -m 755 "$work/uv-$target/uv" "$uv_path"
    rm "$work/uv.tar.gz" "$work/uv-$target/uv"
    rmdir "$work/uv-$target" "$work"
  fi
fi
sync_args=(--locked --python 3.12 --inexact)
for option in "$@"; do
  case "$option" in
    --semantic|--rag) sync_args+=(--extra "${option#--}") ;;
  esac
done
"$uv_path" sync "${sync_args[@]}"
exec .venv/bin/python -m researchvault.launcher setup "$@"
