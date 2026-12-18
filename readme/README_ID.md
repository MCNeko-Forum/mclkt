# Penerjemah Kunci Bahasa Bedrock

[English](../README.md) | [简体中文](README_ZH_HANS.md) | [梗体中文](README_ZH_MEME.md) | [繁體中文](README_ZH_HANT.md) | [粵語](README_YUE.md) | [日本語](README_JA.md) | [한국어](README_KO.md) | [Русский](README_RU.md) | **Bahasa Indonesia** | [Deutsch](README_DE.md)

Alat web murni frontend: unggah resource pack Minecraft Bedrock Edition atau berkas kunci bahasa, lalu folder `texts` akan terdeteksi otomatis dan diterjemahkan ke bahasa target. Semua pemrosesan berkas dilakukan secara lokal di browser, tidak ada yang diunggah ke server.

**Penggunaan online**: <https://www.mcneko.com/tools/rp-translator/> (Anda juga dapat men-deploy berkas statis repositori ini ke server HTTP/HTTPS mana pun; diperlukan koneksi internet untuk memuat dependensi CDN dan layanan terjemahan.)

## Fitur

- **Mode paket penuh**: Unggah `.mcpack` / `.mcaddon` / `.zip`, deteksi otomatis folder `texts` di kedalaman berapa pun, dukungan terjemahan ke beberapa bahasa target, koreksi hasil terjemahan, sinkronisasi otomatis `languages.json`, dan struktur paket asli dipertahankan saat ekspor
- **Mode paket penuh (batch)**: Unggah beberapa resource pack sekaligus, diproses secara terpisah per paket, mendukung terjemahan sekali klik, unduh per paket, dan unduh paket terpadu
- **Mode satu berkas bahasa**: Unggah satu `.lang` / `.txt`, terjemahan ke beberapa bahasa target, hasil dikumpulkan dan diunduh sebagai paket (termasuk berkas sumber)
- **Mode satu berkas bahasa (batch)**: Unggah beberapa berkas bahasa sekaligus, diterjemahkan secara terpisah, diunduh bersama sebagai paket
- **Penanganan kode format**: Kode warna/format `§` diganti dengan placeholder, seluruh kalimat diterjemahkan lalu dikembalikan ke posisi semula; atau jika dicentang, dihapus dan menghasilkan teks biasa
- **Pratinjau/koreksi berkas sumber**: Berkas sumber dan terjemahan di semua mode dapat dilihat dan diedit online; ekspor menggunakan konten yang telah diubah
- Mendukung 29 bahasa resmi Bedrock Edition dan kompatibel dengan alias kode nonstandar seperti `en_UK`
- Mode gelap, ramah seluler, tab dapat digulir dalam satu baris

## Teknologi

- Antarmuka: [MDUI 2.x](https://www.mdui.org/) + Material Icons + Alibaba PuHuiTi
- Penanganan arsip: [JSZip](https://stuk.github.io/jszip/)
- Layanan terjemahan: [xnx3/translate](https://github.com/xnx3/translate) (pembatasan 3 detik, deduplikasi teks, fallback ke teks asli jika gagal)

## Struktur proyek

```
├── index.html          # Struktur halaman
├── 需求文档.md          # Spesifikasi kebutuhan
└── static/
    ├── js/             # Entri app.js dan modul fitur (core / load / translate / export / ui / world / i18n)
    └── css/            # styles.css / fonts.css
```

## Repositori

<https://github.com/MCNeko-Forum/mclkt>

## Lisensi

[Apache License 2.0](../LICENSE)
