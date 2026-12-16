# Ollama Peak Time Status

Ollama Cloud の DeepSeek モデル（DeepSeek-V4.1-Flash / DeepSeek-V4-Pro）の **peak / off-peak** 状態と、次の切替までの残り時間を VS Code のステータスバーに表示する拡張機能です。

```text
🦙 🟢 off-peak · 3h12m
🦙 🔴 peak · 1h45m
```

## 機能

- ステータスバーに `🦙 🟢 off-peak · 3h12m` の形式で表示
  - `🟢` = off-peak、`🔴` = peak
  - 残り時間は 1 分単位（切り上げ）。期間が終了するまで `0m` にはなりません
- マウスオーバー時のツールチップに、次の切替時刻を **UTC とローカル時刻** の両方で表示
- ステータスバーは 1 分ごとの境界で更新。スリープ復帰や時計変更後も次の更新で現在時刻に追従
- ネットワークアクセス・API キー不要。すべて端末の現在時刻からローカルに計算

## 表示例

| 状況 | 表示 |
| --- | --- |
| 平日の off-peak（次は peak） | `🦙 🟢 off-peak · 3h12m` |
| peak 中（次は off-peak） | `🦙 🔴 peak · 1h45m` |
| 週末（次は月曜 12:00 UTC の peak） | `🦙 🟢 off-peak · 2d 18h` |

残り時間の表記:

- 1 時間未満: `45m`
- 1 日未満: `3h12m`（分が 0 のときは `3h`）
- 1 日以上: `2d 18h`、`1d 2h 5m`（0 の単位は省略）

## peak / off-peak のスケジュール

| 期間 | 曜日・時刻（UTC） |
| --- | --- |
| **peak** | 月曜〜金曜 12:00–18:00 UTC |
| **off-peak** | 上記以外のすべての時間（週末は終日 off-peak） |

- 境界は 12:00 UTC から peak 開始、18:00 UTC から off-peak 開始（18:00 ちょうどは off-peak）
- 判定は **UTC** 基準です。ローカルタイムゾーンや祝日は考慮しません
- off-peak 料金は peak の半額です
- 出典: [Ollama Pricing](https://ollama.com/pricing)（2026-12-16 確認）
- スケジュールが変更された場合は `src/peakTime.ts` の定数とテストを更新してください

## インストール

### VSIX ファイルからインストール

```sh
pnpm install
pnpm run package
code --install-extension ollama-peak-time-status-0.1.0.vsix
```

VS Code の拡張機能ビューから「VSIX からのインストール...」で作成した `.vsix` を選んでもインストールできます。

## 開発

必要条件: Node.js 22 以上、pnpm、VS Code 1.85 以上。

```sh
pnpm install
pnpm run compile   # TypeScript を out/ にビルド
pnpm run watch     # ファイル変更を監視してビルド
pnpm run check     # 型チェック + ユニットテスト
pnpm run package   # VSIX を作成
```

デバッグ実行: VS Code でこのフォルダを開き、`F5`（Run Extension）を実行すると Extension Development Host が起動します。

### 誤公開の防止について

`package.json` に `"private": true` を設定しても、**`vsce publish` はこの `private` 設定を無視します**（VS Code Marketplace への公開は止められません）。Marketplace へ誤って公開しないよう、以下を守ってください。

- 通常は `vsce login` を実行せず、`VSCE_PAT` などの Marketplace 用トークンを保存・常設しない
- 公開用の CI ワークフローや publish スクリプトを追加しない
- 公開するときだけ、一時的に有効な PAT を渡して `vsce publish` を実行する

### 構成

```text
src/
  peakTime.ts       # peak/off-peak の判定・残り時間の計算・表示文字列（vscode 非依存）
  peakTime.test.ts  # peakTime.ts のユニットテスト（node:test）
  extension.ts      # ステータスバー、ツールチップ、更新タイマー
```

### テスト

```sh
pnpm test
```

## ライセンス

MIT License（`LICENSE` ファイルを参照）

本拡張機能は Ollama または DeepSeek とは提携・承認関係にありません。
