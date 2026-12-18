# 베드락 언어 키 번역기

[English](../README.md) | [简体中文](README_ZH_HANS.md) | [梗体中文](README_ZH_MEME.md) | [繁體中文](README_ZH_HANT.md) | [粵語](README_YUE.md) | [日本語](README_JA.md) | **한국어** | [Русский](README_RU.md) | [Bahasa Indonesia](README_ID.md) | [Deutsch](README_DE.md)

순수 프론트엔드 웹 도구: Minecraft 베드락 에디션 리소스 팩 또는 언어 키 파일을 업로드하면 `texts` 폴더를 자동으로 인식하고 대상 언어로 번역합니다. 모든 파일 처리는 브라우저에서 로컬로 이루어지며 서버에 업로드하지 않습니다.

**온라인 사용**: <https://www.mcneko.com/tools/rp-translator/> (이 저장소의 정적 파일을 임의의 HTTP/HTTPS 서버에 배포하여 사용할 수도 있습니다. CDN 종속성과 번역 서비스를 불러오기 위해 인터넷 연결이 필요합니다.)

## 기능

- **전체 팩 모드**: `.mcpack` / `.mcaddon` / `.zip` 업로드, 모든 깊이의 `texts` 폴더 자동 인식, 다중 대상 언어 번역, 번역 결과 교정, `languages.json` 자동 동기화, 내보낼 때 원래 팩 구조 유지
- **전체 팩 모드(일괄)**: 여러 리소스 팩을 한 번에 업로드하여 팩별로 독립 처리, 원클릭 번역, 팩별 다운로드 및 통합 패키지 다운로드 지원
- **단일 언어 파일 모드**: 단일 `.lang` / `.txt` 업로드, 다중 대상 언어 번역, 결과 누적 및 패키지 다운로드(원본 파일 포함)
- **단일 언어 파일 모드(일괄)**: 여러 언어 파일을 한 번에 업로드하여 각각 독립 번역, 통합 패키지 다운로드
- **형식 코드 처리**: `§` 색상/형식 코드를 자리 표시자로 바꿔 문장 전체를 번역한 뒤 원래 위치에 복원하거나, 체크하면 삭제하고 일반 텍스트로 출력
- **원본 파일 미리보기/교정**: 모든 모드에서 원본 파일과 번역문을 온라인으로 보고 수정할 수 있으며, 내보낼 때 수정된 내용을 사용
- 베드락 에디션 공식 언어 29종 지원, `en_UK` 같은 비표준 코드 별칭 호환
- 다크 모드, 모바일 지원, 한 줄로 스크롤 가능한 탭

## 기술 스택

- UI: [MDUI 2.x](https://www.mdui.org/) + Material Icons + Alibaba PuHuiTi
- 아카이브 처리: [JSZip](https://stuk.github.io/jszip/)
- 번역 서비스: [xnx3/translate](https://github.com/xnx3/translate) (3초 속도 제한, 중복 텍스트 제거, 실패 시 원문으로 폴백)

## 디렉터리 구조

```
├── index.html          # 페이지 구조
├── 需求文档.md          # 요구사항 명세
└── static/
    ├── js/             # app.js 진입점 및 기능 모듈 (core / load / translate / export / ui / world / i18n)
    └── css/            # styles.css / fonts.css
```

## 저장소

<https://github.com/MCNeko-Forum/mclkt>

## 라이선스

[Apache License 2.0](../LICENSE)
