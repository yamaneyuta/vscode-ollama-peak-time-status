#!/usr/bin/env bash
set -euo pipefail

# 依存関係をインストールし、VSIX を作成して VS Code にインストールする。
# 使い方: bash scripts/install.sh

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if ! command -v pnpm >/dev/null 2>&1; then
  echo "Error: pnpm が見つかりません。pnpm をインストールしてください。" >&2
  exit 1
fi

if ! command -v code >/dev/null 2>&1; then
  echo "Error: 'code' コマンドが見つかりません。VS Code をインストールし、PATH に 'code' を追加してください。" >&2
  exit 1
fi

echo "==> 依存関係をインストールしています"
pnpm install --frozen-lockfile

echo "==> VSIX を作成しています"
pnpm run package

NAME="$(node -p "require('./package.json').name")"
VERSION="$(node -p "require('./package.json').version")"
VSIX="$ROOT_DIR/${NAME}-${VERSION}.vsix"

if [ ! -f "$VSIX" ]; then
  echo "Error: VSIX ファイルが見つかりません: $VSIX" >&2
  exit 1
fi

echo "==> 拡張機能をインストールしています: ${NAME}-${VERSION}.vsix"
code --install-extension "$VSIX"
