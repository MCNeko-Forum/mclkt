# 基岩版語言鍵值翻譯器

[English](../README.md) | [简体中文](README_ZH_HANS.md) | [梗体中文](README_ZH_MEME.md) | [繁體中文](README_ZH_HANT.md) | **粵語** | [日本語](README_JA.md) | [한국어](README_KO.md) | [Русский](README_RU.md) | [Bahasa Indonesia](README_ID.md) | [Deutsch](README_DE.md)

純前端網頁工具：上傳 Minecraft 基岩版資源包或者語言鍵值檔案，自動認出 `texts` 資料夾再翻譯成目標語言。所有檔案處理都喺瀏覽器本地搞掂，唔會上傳去伺服器。

**線上使用**：<https://www.mcneko.com/tools/rp-translator/>（都可以將呢個倉庫嘅靜態檔案部署去任何 HTTP/HTTPS 伺服器度用；要連網載入 CDN 依賴同翻譯服務）

## 功能

- **成包模式**：上傳 `.mcpack` / `.mcaddon` / `.zip`，自動認出任意層級嘅 `texts` 資料夾，支援多目標語言翻譯、翻譯結果校對、`languages.json` 自動同步，匯出保留原本嘅包結構
- **成包模式（批量）**：一次上傳多個資源包，逐包獨立處理，支援一鍵翻譯、逐包下載同統一打包下載
- **單語言檔案模式**：上傳單個 `.lang` / `.txt`，翻譯成多個目標語言，結果累積、打包下載（連源檔案）
- **單語言檔案模式（批量）**：一次上傳多個語言檔案，獨立翻譯，統一打包下載
- **格式代碼處理**：將 `§` 顏色/格式代碼換成佔位符，成句翻譯完再原位還原；或者勾選後直接刪除，輸出純文字
- **源檔案預覽/校對**：所有模式嘅源檔案同譯文都可以線上睇同改，匯出用改完嘅內容
- 支援 29 種基岩版官方語言，兼容 `en_UK` 等非標準代碼別名
- 深色模式、手機適配、標籤頁單行可以滑動

## 技術棧

- 界面：[MDUI 2.x](https://www.mdui.org/) + Material Icons + 阿里巴巴普惠體
- 壓縮檔處理：[JSZip](https://stuk.github.io/jszip/)
- 翻譯服務：[xnx3/translate](https://github.com/xnx3/translate)（有 3 秒限流、重複文字去重、失敗就回退原文）

## 目錄結構

```
├── index.html          # 頁面結構
├── 需求文档.md          # 需求規格
└── static/
    ├── js/             # app.js 入口及各功能模組（core / load / translate / export / ui / world / i18n）
    └── css/            # styles.css / fonts.css
```

## 本倉庫

<https://github.com/MCNeko-Forum/mclkt>

## 開源協議

[Apache License 2.0](../LICENSE)
