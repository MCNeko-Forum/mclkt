# 統合版言語キー翻訳ツール

[English](../README.md) | [简体中文](README_ZH_HANS.md) | [梗体中文](README_ZH_MEME.md) | [繁體中文](README_ZH_HANT.md) | [粵語](README_YUE.md) | **日本語** | [한국어](README_KO.md) | [Русский](README_RU.md) | [Bahasa Indonesia](README_ID.md) | [Deutsch](README_DE.md)

純フロントエンドの Web ツール：Minecraft 統合版のリソースパックまたは言語キーファイルをアップロードすると、`texts` フォルダを自動検出して対象言語に翻訳します。ファイル処理はすべてブラウザ内で完結し、サーバーにはアップロードされません。

**オンライン版**：<https://www.mcneko.com/tools/rp-translator/>（本リポジトリの静的ファイルを任意の HTTP/HTTPS サーバーにデプロイして利用することもできます。CDN 依存と翻訳サービスを読み込むため、インターネット接続が必要です）

## 機能

- **パックモード**：`.mcpack` / `.mcaddon` / `.zip` をアップロードすると、任意の階層にある `texts` フォルダを自動検出し、複数対象言語への翻訳、翻訳結果の校正、`languages.json` の自動同期に対応。エクスポート時は元のパック構造を維持
- **パックモード（一括）**：複数のリソースパックを一度にアップロードし、パックごとに個別処理。一括翻訳、個別ダウンロード、まとめてのパッケージダウンロードに対応
- **単一言語ファイルモード**：単一の `.lang` / `.txt` をアップロードし、複数の対象言語へ翻訳。結果を蓄積してパッケージダウンロード（元ファイルを含む）
- **単一言語ファイルモード（一括）**：複数の言語ファイルを一度にアップロードし、個別に翻訳してまとめてパッケージダウンロード
- **フォーマットコード処理**：`§` の色・書式コードをプレースホルダーに置き換えて文単位で翻訳した後、元の位置に復元。またはチェックを入れて削除しプレーンテキストとして出力
- **元ファイルのプレビュー／校正**：すべてのモードで元ファイルと訳文をオンラインで確認・編集可能。エクスポートには編集後の内容を使用
- 統合版の公式 29 言語に対応し、`en_UK` などの非標準コード別名にも対応
- ダークモード、モバイル対応、タブの横スクロール表示

## 技術スタック

- UI：[MDUI 2.x](https://www.mdui.org/) + Material Icons + Alibaba PuHuiTi
- アーカイブ処理：[JSZip](https://stuk.github.io/jszip/)
- 翻訳サービス：[xnx3/translate](https://github.com/xnx3/translate)（3 秒のレート制限、重複テキストの除去、失敗時は原文へフォールバック）

## ディレクトリ構成

```
├── index.html          # ページ構造
├── 需求文档.md          # 要件仕様
└── static/
    ├── js/             # app.js のエントリと各機能モジュール（core / load / translate / export / ui / world / i18n）
    └── css/            # styles.css / fonts.css
```

## リポジトリ

<https://github.com/MCNeko-Forum/mclkt>

## ライセンス

[Apache License 2.0](../LICENSE)
