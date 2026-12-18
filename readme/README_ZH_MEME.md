# 基岩版语言键值翻译器

[English](../README.md) | [简体中文](README_ZH_HANS.md) | **梗体中文** | [繁體中文](README_ZH_HANT.md) | [粵語](README_YUE.md) | [日本語](README_JA.md) | [한국어](README_KO.md) | [Русский](README_RU.md) | [Bahasa Indonesia](README_ID.md) | [Deutsch](README_DE.md)

纯前端整活工具：把 Minecraft 基岩版资源包或者语言键值文件扔进来，自动认出 `texts` 文件夹然后翻译成目标语言。全程在浏览器本地处理，绝不往服务器上传半点东西。

**在线开整**：<https://www.mcneko.com/tools/rp-translator/>（也可以把仓库静态文件丢到随便一个 HTTP/HTTPS 服务器上用；需要联网加载 CDN 依赖和翻译服务）

## 功能

- **整包模式**：上传 `.mcpack` / `.mcaddon` / `.zip`，自动识别任意层级的 `texts` 文件夹，支持多目标语言翻译、翻译结果校对、`languages.json` 自动同步，导出还保留原来的包结构
- **整包模式（批量）**：一次扔多个资源包，一包一包独立处理，支持一键翻译、逐包下载和统一打包下载
- **单语言文件模式**：上传单个 `.lang` / `.txt`，多目标语言翻译，结果攒起来打包下载（连源文件一起）
- **单语言文件模式（批量）**：一次上传多个语言文件，各自独立翻译，统一打包下载
- **格式代码处理**：把 `§` 颜色/格式代码换成占位符整句翻译后再原位还原，或者勾选后直接删掉输出纯文本
- **源文件预览/校对**：所有模式的源文件与译文都能在线看和改，导出时用改过的内容
- 支持 29 种基岩版官方语言，连 `en_UK` 这种非标准代码别名也认得
- 深色模式、手机适配、标签页单行可滑动

## 技术栈

- 界面：[MDUI 2.x](https://www.mdui.org/) + Material Icons + 阿里巴巴普惠体
- 归档处理：[JSZip](https://stuk.github.io/jszip/)
- 翻译服务：[xnx3/translate](https://github.com/xnx3/translate)（含 3 秒限流、重复文本去重、翻译失败就回退原文）

## 目录结构

```
├── index.html          # 页面结构
├── 需求文档.md          # 需求规格
└── static/
    ├── js/             # app.js 入口及各功能模块（core / load / translate / export / ui / world / i18n）
    └── css/            # styles.css / fonts.css
```

## 本仓库

<https://github.com/MCNeko-Forum/mclkt>

## 开源协议

[Apache License 2.0](../LICENSE)
