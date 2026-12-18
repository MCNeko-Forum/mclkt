# Bedrock-Sprachschlüssel-Übersetzer

[English](../README.md) | [简体中文](README_ZH_HANS.md) | [梗体中文](README_ZH_MEME.md) | [繁體中文](README_ZH_HANT.md) | [粵語](README_YUE.md) | [日本語](README_JA.md) | [한국어](README_KO.md) | [Русский](README_RU.md) | [Bahasa Indonesia](README_ID.md) | **Deutsch**

Reines Frontend-Webtool: Lade ein Minecraft-Bedrock-Edition-Ressourcenpaket oder eine Sprachschlüsseldatei hoch, und der `texts`-Ordner wird automatisch erkannt und in die Zielsprache übersetzt. Die gesamte Dateiverarbeitung findet lokal in deinem Browser statt – nichts wird auf einen Server hochgeladen.

**Online verwenden**: <https://www.mcneko.com/tools/rp-translator/> (Du kannst die statischen Dateien dieses Repositories auch auf einem beliebigen HTTP-/HTTPS-Server bereitstellen; für CDN-Abhängigkeiten und den Übersetzungsdienst ist eine Internetverbindung erforderlich.)

## Funktionen

- **Vollständiger Paketmodus**: `.mcpack` / `.mcaddon` / `.zip` hochladen, `texts`-Ordner auf jeder Ebene automatisch erkennen, Übersetzung in mehrere Zielsprachen, Korrektur der Übersetzungen, automatische Synchronisierung der `languages.json` und Beibehaltung der ursprünglichen Paketstruktur beim Export
- **Vollständiger Paketmodus (Stapel)**: Mehrere Ressourcenpakete auf einmal hochladen, jedes Paket unabhängig verarbeiten, Übersetzung per Klick, Download pro Paket und gemeinsamer Download als Archiv
- **Einzelner Sprachdateimodus**: Eine `.lang`- / `.txt`-Datei hochladen, Übersetzung in mehrere Zielsprachen, Ergebnisse sammeln und als Archiv herunterladen (einschließlich Quelldatei)
- **Einzelner Sprachdateimodus (Stapel)**: Mehrere Sprachdateien auf einmal hochladen, unabhängig übersetzen und gemeinsam als Archiv herunterladen
- **Formatcode-Verarbeitung**: `§`-Farb-/Formatcodes werden durch Platzhalter ersetzt, der ganze Satz wird übersetzt und die Codes danach an ihrer ursprünglichen Stelle wiederhergestellt; oder sie werden nach Aktivierung der Option entfernt und als reiner Text ausgegeben
- **Quelldatei-Vorschau/Korrektur**: Quelldateien und Übersetzungen können in allen Modi online angesehen und bearbeitet werden; der Export verwendet den geänderten Inhalt
- Unterstützt 29 offizielle Bedrock Edition-Sprachen und ist kompatibel mit nicht standardmäßigen Code-Aliassen wie `en_UK`
- Dunkelmodus, mobile Optimierung, einzeilig scrollbare Registerkarten

## Technologie-Stack

- Oberfläche: [MDUI 2.x](https://www.mdui.org/) + Material Icons + Alibaba PuHuiTi
- Archivverarbeitung: [JSZip](https://stuk.github.io/jszip/)
- Übersetzungsdienst: [xnx3/translate](https://github.com/xnx3/translate) (mit 3-Sekunden-Ratenbegrenzung, Deduplizierung wiederholter Texte und Rückfall auf den Ausgangstext bei Fehlern)

## Projektstruktur

```
├── index.html          # Seitenstruktur
├── 需求文档.md          # Anforderungsspezifikation
└── static/
    ├── js/             # app.js-Einstieg und Funktionsmodule (core / load / translate / export / ui / world / i18n)
    └── css/            # styles.css / fonts.css
```

## Repository

<https://github.com/MCNeko-Forum/mclkt>

## Lizenz

[Apache License 2.0](../LICENSE)
