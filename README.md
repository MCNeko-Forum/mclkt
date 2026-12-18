# Bedrock Language Key Translator

**English** | [简体中文](readme/README_ZH_HANS.md) | [梗体中文](readme/README_ZH_MEME.md) | [繁體中文](readme/README_ZH_HANT.md) | [粵語](readme/README_YUE.md) | [日本語](readme/README_JA.md) | [한국어](readme/README_KO.md) | [Русский](readme/README_RU.md) | [Bahasa Indonesia](readme/README_ID.md) | [Deutsch](readme/README_DE.md)

A pure frontend web tool: upload a Minecraft Bedrock Edition resource pack or language key file, and it automatically detects the `texts` folder and translates it into the target language. All file processing is done locally in your browser; nothing is uploaded to a server.

**Online**: <https://www.mcneko.com/tools/rp-translator/> (you can also deploy the static files in this repository to any HTTP/HTTPS server; an internet connection is required to load CDN dependencies and the translation service.)

## Features

- **Pack mode**: Upload `.mcpack` / `.mcaddon` / `.zip`; automatically detects `texts` folders at any depth, supports multi-target-language translation, translation proofreading, automatic `languages.json` syncing, and preserves the original pack structure on export
- **Pack mode (batch)**: Upload multiple resource packs at once; each pack is processed independently, with one-click translation, per-pack download, and unified packaged download
- **Single language file mode**: Upload a single `.lang` / `.txt` file, translate into multiple target languages, accumulate results, and download as a package (including the source file)
- **Single language file mode (batch)**: Upload multiple language files at once, translate each independently, and download them together as a package
- **Format code handling**: Replace `§` color/format codes with placeholders, translate the whole sentence, then restore them in place; or check the option to remove them and output plain text
- **Source preview/proofreading**: Source files and translations in all modes can be viewed and edited online; exports use the modified content
- Supports 29 official Bedrock Edition languages and is compatible with non-standard code aliases such as `en_UK`
- Dark mode, mobile-friendly layout, single-line scrollable tabs

## Tech Stack

- UI: [MDUI 2.x](https://www.mdui.org/) + Material Icons + Alibaba PuHuiTi
- Archive handling: [JSZip](https://stuk.github.io/jszip/)
- Translation service: [xnx3/translate](https://github.com/xnx3/translate) (with 3-second rate limiting, duplicate text deduplication, and fallback to the source text on failure)

## Project Structure

```
├── index.html          # Page structure
├── 需求文档.md          # Requirements specification
└── static/
    ├── js/             # app.js entry and feature modules (core / load / translate / export / ui / world / i18n)
    └── css/            # styles.css / fonts.css
```

## Repository

<https://github.com/MCNeko-Forum/mclkt>

## License

[Apache License 2.0](./LICENSE)
