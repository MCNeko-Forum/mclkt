// 基岩版官方支持的 29 种语言（来源：Microsoft Learn Add-On Pack Contents）
export const BEDROCK_LANGUAGES = {
  en_US: '英语（美国）', en_GB: '英语（英国）', de_DE: '德语（德国）',
  fr_FR: '法语（法国）', fr_CA: '法语（加拿大）', it_IT: '意大利语（意大利）',
  ja_JP: '日语（日本）', ko_KR: '韩语（韩国）', zh_CN: '简体中文（中国大陆）',
  zh_TW: '繁体中文（中国台湾）', ru_RU: '俄语（俄罗斯）', es_ES: '西班牙语（西班牙）',
  es_MX: '西班牙语（墨西哥）', pt_BR: '葡萄牙语（巴西）', pt_PT: '葡萄牙语（葡萄牙）',
  nl_NL: '荷兰语（荷兰）', bg_BG: '保加利亚语', cs_CZ: '捷克语',
  da_DK: '丹麦语', el_GR: '希腊语', fi_FI: '芬兰语',
  hu_HU: '匈牙利语', id_ID: '印尼语', nb_NO: '挪威语',
  pl_PL: '波兰语', sk_SK: '斯洛伐克语', sv_SE: '瑞典语',
  tr_TR: '土耳其语', uk_UA: '乌克兰语'
};

// 基岩语言代码 → xnx3/translate 语言名（地区变体共享同一翻译语言，已对照 api.translate.zvo.cn/language.json 核实）
export const TRANSLATE_LANGUAGES = {
  en_US: 'english', en_GB: 'english', de_DE: 'deutsch',
  fr_FR: 'french', fr_CA: 'french', it_IT: 'italian',
  ja_JP: 'japanese', ko_KR: 'korean', zh_CN: 'chinese_simplified',
  zh_TW: 'chinese_traditional', ru_RU: 'russian', es_ES: 'spanish',
  es_MX: 'spanish', pt_BR: 'portuguese', pt_PT: 'portuguese',
  nl_NL: 'dutch', bg_BG: 'bulgarian', cs_CZ: 'czech',
  da_DK: 'danish', el_GR: 'greek', fi_FI: 'finnish',
  hu_HU: 'hungarian', id_ID: 'indonesian', nb_NO: 'norwegian',
  pl_PL: 'polish', sk_SK: 'slovak', sv_SE: 'swedish',
  tr_TR: 'turkish', uk_UA: 'ukrainian'
};

// 非标准语言代码别名（部分资源包误用 en_UK）：查语言表前归一化，目标语言列表只含 29 种标准语言
export const LANGUAGE_ALIASES = { en_UK: 'en_GB' };

// 源语言：'auto' 表示按文本自动识别；其余取基岩语言码（.lang 可从文件名推断，mcpack/mcaddon 取包内实际语言文件）
export const SOURCE_AUTO = 'auto';

// translate.js 语种识别按文字体系区分：拉丁语系里只细分法/西/意/葡，其余（英/德/荷等）归到 english，可在下拉手动改
export const RECOGNIZED_SOURCES = {
  english: 'en_US', chinese_simplified: 'zh_CN', chinese_traditional: 'zh_TW',
  japanese: 'ja_JP', korean: 'ko_KR', russian: 'ru_RU', greek: 'el_GR',
  french: 'fr_FR', spanish: 'es_ES', italian: 'it_IT', portuguese: 'pt_PT', romance: 'fr_FR'
};

// 翻译服务（设置弹窗选择）：client.edge 浏览器直连微软翻译（免服务器，官方文档推荐）；translate.service 为开源公共服务（负载高易故障）
export const SERVICES = ['client.edge', 'translate.service'];
