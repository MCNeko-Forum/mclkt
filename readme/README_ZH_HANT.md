# 基岩版語言鍵值翻譯器

[English](../README.md) | [简体中文](README_ZH_HANS.md) | [梗体中文](README_ZH_MEME.md) | **繁體中文** | [粵語](README_YUE.md) | [日本語](README_JA.md) | [한국어](README_KO.md) | [Русский](README_RU.md) | [Bahasa Indonesia](README_ID.md) | [Deutsch](README_DE.md)

純前端網頁工具：上傳 Minecraft 基岩版資源包或語言鍵值檔案，自動辨識 `texts` 資料夾並翻譯成目標語言。所有檔案處理均在瀏覽器本機完成，不會上傳至伺服器。

**線上使用**：<https://www.mcneko.com/tools/rp-translator/>（也可將本儲存庫靜態檔案部署到任意 HTTP/HTTPS 伺服器存取；需連網載入 CDN 相依套件與翻譯服務）。

## 功能

- **整包模式**：上傳 `.mcpack` / `.mcaddon` / `.zip`，自動辨識任意層級的 `texts` 資料夾，支援多目標語言翻譯、翻譯結果校對、`languages.json` 自動同步，匯出保留原包結構
- **整包模式（批次）**：一次上傳多個資源包，逐包獨立處理，支援一鍵翻譯、逐包下載與統一打包下載
- **單語言檔案模式**：上傳單個 `.lang` / `.txt`，多目標語言翻譯，結果累積、打包下載（含原始檔）
- **單語言檔案模式（批次）**：一次上傳多個語言檔案，獨立翻譯，統一打包下載
- **格式代碼處理**：`§` 顏色/格式代碼替換為佔位符整句翻譯後原位還原，或勾選後直接刪除輸出純文字
- **原始檔預覽/校對**：所有模式的原始檔與譯文均可線上檢視和修改，匯出使用修改後內容
- 支援 29 種基岩版官方語言，相容 `en_UK` 等非標準代碼別名
- 深色模式、行動裝置適配、分頁單行可滑動

## 技術棧

- 介面：[MDUI 2.x](https://www.mdui.org/) + Material Icons + 阿里巴巴普惠體
- 封存處理：[JSZip](https://stuk.github.io/jszip/)
- 翻譯服務：[xnx3/translate](https://github.com/xnx3/translate)（含 3 秒限流、重複文字去重、失敗回退原文）

## 目錄結構

```
├── index.html          # 頁面結構
├── 需求文档.md          # 需求規格
└── static/
    ├── js/             # app.js 入口及各功能模組（core / load / translate / export / ui / world / i18n）
    └── css/            # styles.css / fonts.css
```

## 本儲存庫

<https://github.com/MCNeko-Forum/mclkt>

## 開源協議

[Apache License 2.0](../LICENSE)
