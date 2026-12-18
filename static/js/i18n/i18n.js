import { toSimplified } from './simplified.js';

let language = 'zh_hans';
const dictionaries = new Map();
const targetNames = new Map();
const bindings = new WeakMap();
const targets = new Set();
// WeakRef 要 Chromium 84+/Firefox 79+/Safari 14.1+：旧内核退回强引用，
// 只在切语言时多遍历一些已离屏的节点，功能与文案不受影响。
const Ref = typeof WeakRef === 'function' ? WeakRef : class { constructor(value) { this.value = value; } deref() { return this.value; } };
const locales = { zh_hans: 'zh-CN', zh_meme: 'zh-CN', zh_hant: 'zh-TW', yue: 'yue-Hant-HK', lzh: 'lzh-Hant', lzh_hans: 'lzh-Hans', ja: 'ja-JP', ko: 'ko-KR', en_us: 'en-US', ru: 'ru-RU', id: 'id-ID', de: 'de-DE' };
// 简体文言不维护独立语言文件，加载时直接由对应的基础语言词典逐字转换。
const derivedLanguages = { lzh_hans: 'lzh' };
export const sourceLanguage = code => derivedLanguages[code] || code;
export { toSimplified };
let loading = 0;
// 旧版 Chromium（< 93）没有 Object.hasOwn，而 isLanguage 在模块顶层就会调用；
// 这里退回 hasOwnProperty，避免整份 app.js 在初始化阶段直接抛错停摆。
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
export const locale = () => locales[language];
export const currentLanguage = () => language;
export const isLanguage = code => hasOwn(locales, code);

// 文言文界面数字统一用汉字：〇一二三四五六七八九十百千萬億，十进位数按「十百千萬」逐级组合。
// 只做展示层转换，计算、比较、存储仍用阿拉伯数字，避免把数值语义也改掉。
const DIGITS = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const UNITS = ['', '十', '百', '千'];
const GROUPS = ['', '萬', '億'];
// 四位一节的传统中文计数：1234 → 一千二百三十四，12345 → 一萬二千三百四十五。
// 节内最高位的「一十」省略为「十」（十、十一、十九）；非首节一律读全「一十」（一萬〇一十）。
function hanGroup(value, leading) {
  const digits = [];
  while (value > 0) { digits.push(value % 10); value = Math.floor(value / 10); }
  const highest = digits.length - 1;
  let result = '', pending = false;
  for (let unit = highest; unit >= 0; unit--) {
    const digit = digits[unit];
    if (digit) {
      // 连续的零只读一个「〇」，如 1005 → 一千〇五；末尾的零不读，如 100 → 一百。
      if (pending) { result += '〇'; pending = false; }
      const omitOne = leading && digit === 1 && unit === 1 && unit === highest;
      result += omitOne ? '十' : `${DIGITS[digit]}${UNITS[unit]}`;
    } else if (digits.slice(0, unit).some(d => d)) pending = true;
  }
  return result;
}
function hanNumber(value) {
  if (!Number.isFinite(value)) return String(value);
  const negative = value < 0;
  const integer = Math.floor(Math.abs(value));
  if (integer === 0) return `${negative ? '負' : ''}〇`;
  const sections = [];
  let rest = integer;
  while (rest > 0) { sections.push(rest % 10000); rest = Math.floor(rest / 10000); }
  let result = '', pending = false;
  for (let group = sections.length - 1; group >= 0; group--) {
    const section = sections[group];
    if (section) {
      // 高位节与低位节之间：整节为零或千位空缺都只补一个「〇」，如 10005 → 一萬〇五、100005 → 十萬〇五。
      // 只有首节允许省略「一十」；补过「〇」的节必须读全（10010 → 一萬〇一十，1010 → 一千〇一十）。
      const leading = !result;
      if (pending || (result && section < 1000)) { result += '〇'; pending = false; }
      result += hanGroup(section, leading) + GROUPS[group];
    } else if (result) pending = true;
  }
  return `${negative ? '負' : ''}${result}`;
}
// 十进制小数位按逐位读，百分号之类的单位后缀由调用方保留。
function hanDecimal(value) {
  const text = String(value);
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  if (!match) return text;
  const [, sign, integer, fraction] = match;
  let result = hanNumber(Number(integer));
  if (fraction) result += '·' + [...fraction].map(d => DIGITS[Number(d)]).join('');
  return `${sign === '-' ? '負' : ''}${result}`;
}
// 界面数字的唯一出口：文言文转汉字，其他语言保持原样。
export function displayNumber(value) {
  if (language !== 'lzh' && language !== 'lzh_hans') return String(value);
  const text = String(value);
  if (!/^-?\d+(\.\d+)?$/.test(text)) return text;
  const result = hanDecimal(Number(text));
  return language === 'lzh_hans' ? toSimplified(result) : result;
}
export function matchLanguage(tags) {
  for (const tag of tags || []) {
    const [languageTag, ...rest] = String(tag).toLowerCase().split('-').filter(Boolean);
    if (languageTag === 'yue' || (languageTag === 'zh' && rest.includes('yue'))) return 'yue';
    if (languageTag === 'zh' && rest.includes('meme')) return 'zh_meme';
    if (languageTag === 'ja') return 'ja';
    if (languageTag === 'ko') return 'ko';
    if (languageTag === 'en') return 'en_us';
    if (languageTag === 'ru') return 'ru';
    if (languageTag === 'de') return 'de';
    if (languageTag === 'id' || languageTag === 'in') return 'id';
    if (languageTag === 'zh') return rest.includes('hant') || rest.some(part => ['tw', 'hk', 'mo'].includes(part)) ? 'zh_hant' : 'zh_hans';
  }
  return 'en_us';
}
// 地址栏 ?lang= 直接指定界面语言：优先于 Cookie 与浏览器语言，
// 接受语言代码（zh_hans、en_us）与常见地区写法（en、zh-CN、ja-JP）；无法识别时返回空串。
const languageAliases = { en: 'en_us', 'en-gb': 'en_us', jp: 'ja', 'ja-jp': 'ja', 'ko-kr': 'ko', zh: 'zh_hans', 'zh-cn': 'zh_hans', 'zh-sg': 'zh_hans', 'zh-tw': 'zh_hant', 'zh-hk': 'zh_hant', 'zh-mo': 'zh_hant' };
export function languageFromURL(search = location.search) {
  try {
    const raw = new URLSearchParams(search).get('lang');
    if (!raw) return '';
    const key = raw.trim().toLowerCase();
    const code = key.replace(/-/g, '_');
    return hasOwn(locales, code) ? code : languageAliases[key] || '';
  } catch {
    return '';
  }
}
// 把当前语言写回地址栏 ?lang= 参数，刷新或分享后仍显示同一语言。
export function syncLanguageParam(code) {
  try {
    const url = new URL(location.href);
    if (url.searchParams.get('lang') === code) return;
    url.searchParams.set('lang', code);
    history.replaceState(history.state, '', url);
  } catch {}
}
// 基岩版 29 种目标语言的显示名按界面语言翻译，与 Minecraft 官方语言菜单保持同名。
export function targetLanguageName(code) {
  const text = targetNames.get(language)?.[code];
  return typeof text === 'string' && text.trim() ? text : String(code ?? '');
}
export function t(key, params = {}) {
  // 翻译资源只影响文案，不影响功能：缺键时依次回退到简体中文词典、键名本身，
  // 缺参数时保留 {name} 占位，任何情况都不抛错，避免渲染中途被打断。
  let text = dictionaries.get(language)?.[key];
  if (typeof text !== 'string') text = dictionaries.get('zh_hans')?.[key];
  if (typeof text !== 'string') text = key;
  return text.replace(/\{(\w+)\}/g, (match, name) => {
    if (!(name in params)) return match;
    // 数字参数走 displayNumber：文言文下插值也显示汉字，其余语言保持原样。
    const value = params[name];
    return typeof value === 'number' ? displayNumber(value) : String(value);
  });
}
export function installDictionary(code, dictionary) { dictionaries.set(code, dictionary); }
export function installTargetNames(code, dictionary) { targetNames.set(code, dictionary); }
export function bind(element, property, value) {
  let properties = bindings.get(element);
  if (!properties) { bindings.set(element, properties = new Map()); targets.add(new Ref(element)); }
  properties.set(property, value);
  const text = value();
  if (property.startsWith('aria-')) element.setAttribute(property, text);
  else element[property] = text;
  // MDUI select 收起态文案在 Lit render() 里一次性读 menu-item.textContent，
  // 只改 light DOM 不会触发重绘；首次绑定（自动语言非简体）也要刷新宿主。
  refreshHostSelect(element);
  return text;
}
export function refreshTranslations() {
  const selects = new Set();
  for (const target of targets) {
    const element = target.deref();
    if (!element) { targets.delete(target); continue; }
    for (const [property, value] of bindings.get(element)) {
      // 单个绑定取值失败只跳过该绑定，不能中断整轮语言切换。
      try { bind(element, property, value); } catch {}
    }
    const select = element.closest?.('mdui-select');
    if (select) selects.add(select);
  }
  for (const select of selects) select.requestUpdate?.();
}
function refreshHostSelect(element) {
  element.closest?.('mdui-select')?.requestUpdate?.();
}
async function loadDictionaryFile(url, code, label) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${label} ${code}: HTTP ${response.status}`);
  const dictionary = await response.json();
  if (!derivedLanguages[code]) return dictionary;
  return Object.fromEntries(Object.entries(dictionary).map(([key, value]) => [key, typeof value === 'string' ? toSimplified(value) : value]));
}
const languageListeners = new Set();
export function onLanguageChange(listener) { languageListeners.add(listener); return () => languageListeners.delete(listener); }
async function loadDictionary(code, kind) {
  const folder = kind === 'ui' ? '' : `${kind}/`;
  return loadDictionaryFile(new URL(`./${folder}${sourceLanguage(code)}.json`, import.meta.url), code, kind);
}
export async function setLanguage(code, loader = loadDictionary) {
  if (!hasOwn(locales, code)) throw new Error(`Unsupported language: ${code}`);
  const ticket = ++loading;
  try {
    const [dictionary, names] = await Promise.all([
      dictionaries.get(code) || loader(code, 'ui'),
      targetNames.get(code) || loader(code, 'targets')
    ]);
    if (ticket !== loading) return false;
    if (!dictionary || typeof dictionary !== 'object' || !Object.keys(dictionary).length) throw new Error(`Invalid dictionary: ${code}`);
    // 29 种目标语言的译名必须齐全：缺一条就说明语言文件损坏，回退简体中文而不是显示半套名称。
    if (!names || typeof names !== 'object' || Object.keys(names).length !== 29 || Object.entries(names).some(([key, value]) => !/^[a-z]{2}_[A-Za-z]{2}$/.test(key) || typeof value !== 'string' || !value.trim())) throw new Error(`Invalid target names: ${code}`);
    installDictionary(code, dictionary); installTargetNames(code, names);
    language = code;
    // 界面（DOM）像素字体按当前语言切换区域字形：fonts.css 依据 html[data-font-lang] 选字形，
    // 列表外的语言（含 lzh_hans）留空即走简体兜底。
    document.documentElement.dataset.fontLang = code;
    refreshTranslations();
    // 自己拼 HTML 的视图拿不到绑定刷新，靠这个回调重新渲染。
    for (const listener of languageListeners) { try { listener(code); } catch {} }
    return true;
  } catch (error) {
    if (ticket !== loading) return false;
    throw error;
  }
}

// ---- 页面语言初始化：静态文案绑定、Cookie、语言菜单、标题与描述 ----
// 同一域名（host）下的工具共用一份语言记录：Path=/ 且不带 Domain（host-only），
// 当前主机名所有路径都能读取，不同子域之间互不干扰。
const LANGUAGE_COOKIE = 'mcnekoLanguage';
const LANGUAGE_COOKIE_SECONDS = 60 * 60 * 24 * 365;
// 迁移用：兼容各工具历史上各自的 Cookie 名，老用户保留此前选过的语言。
const LEGACY_LANGUAGE_COOKIES = ['wallpaperLanguage', 'achievementLanguage', 'langKeyLanguage', 'skinpackLanguage'];
const LANGUAGE_LABELS = {
  zh_hans: '简体中文',
  zh_meme: '梗体中文',
  zh_hant: '繁體中文',
  yue: '粵語',
  lzh: '文言',
  lzh_hans: '简体文言',
  ja: '日本語',
  ko: '한국어',
  en_us: 'English (US)',
  ru: 'Русский',
  id: 'Bahasa Indonesia',
  de: 'Deutsch',
};

function readLanguageCookie() {
  try {
    const cookies = document.cookie.split('; ');
    const valueOf = name => {
      const part = cookies.find(item => item.startsWith(`${name}=`));
      try { return part ? decodeURIComponent(part.slice(name.length + 1)) : ''; } catch { return ''; }
    };
    const shared = valueOf(LANGUAGE_COOKIE);
    if (isLanguage(shared)) return shared;
    for (const name of LEGACY_LANGUAGE_COOKIES) {
      const code = valueOf(name);
      if (isLanguage(code)) {
        // 提升到共享 Cookie，让同域名下其它工具也能沿用此前的选择。
        try { saveLanguageCookie(code); } catch {}
        return code;
      }
    }
    return '';
  } catch {
    return '';
  }
}

// 切换语言时借 localStorage 的 storage 事件即时广播给同源其它标签页；
// 页面重新可见/获焦时再重读共享 Cookie 兜底（Cookie 本身没有变更事件）。
// Chrome 85 / Firefox 79 / Safari 14.1 均支持。
const LANGUAGE_SYNC_KEY = 'mcnekoLanguageSync';
let sharedLanguageBaseline = '';

function saveLanguageCookie(code) {
  document.cookie = `${LANGUAGE_COOKIE}=${encodeURIComponent(code)}; Max-Age=${LANGUAGE_COOKIE_SECONDS}; Path=/; SameSite=Lax; Secure`;
  sharedLanguageBaseline = code;
  try { localStorage.setItem(LANGUAGE_SYNC_KEY, `${code}:${Date.now()}`); } catch {}
}

// 跟随其它标签页的切换：apply 只刷新本页文案/URL/菜单/元信息，
// 不能再写 Cookie 或广播，否则会在同源标签页之间来回弹。
export function watchSharedLanguage(apply) {
  sharedLanguageBaseline = readLanguageCookie();
  const follow = code => {
    if (!isLanguage(code) || code === currentLanguage()) return;
    sharedLanguageBaseline = code;
    Promise.resolve(apply(code)).catch(() => {});
  };
  window.addEventListener('storage', event => {
    if (event.key === LANGUAGE_SYNC_KEY && event.newValue) follow(String(event.newValue).split(':')[0]);
  });
  const recheck = () => {
    const code = readLanguageCookie();
    if (code && code !== sharedLanguageBaseline) follow(code);
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) recheck(); });
  window.addEventListener('focus', recheck);
}

// 把页面里 data-i18n / data-i18n-html / data-i18n-aria-label 等静态文案接到当前词典。
export function bindStaticText(root = document) {
  for (const element of root.querySelectorAll('[data-i18n]')) {
    bind(element, 'textContent', () => t(element.dataset.i18n));
  }
  // 含标签的文案（例如页脚署名里的链接）按 HTML 写入，避免显示成纯文本
  for (const element of root.querySelectorAll('[data-i18n-html]')) {
    bind(element, 'innerHTML', () => t(element.dataset.i18nHtml));
  }
  for (const property of ['aria-label', 'title', 'content', 'label', 'headline']) {
    for (const element of root.querySelectorAll(`[data-i18n-${property}]`)) {
      bind(element, property, () => t(element.getAttribute(`data-i18n-${property}`)));
    }
  }
}

export function updateLanguageMenu() {
  const trigger = document.querySelector('.language-dropdown [slot="trigger"]');
  if (trigger) {
    const label = LANGUAGE_LABELS[language] || LANGUAGE_LABELS.zh_hans;
    const tooltip = trigger.querySelector('mdui-tooltip');
    if (tooltip) bind(tooltip, 'content', () => t('language', { name: label }));
    bind(trigger, 'aria-label', () => t('language', { name: label }));
  }
  const menu = document.querySelector('.language-menu');
  if (menu) {
    if (!menu.hasAttribute('selects')) menu.setAttribute('selects', 'single');
    if (menu.value !== language) menu.value = language;
  }
  // 跟随其它标签页切换时菜单不会自己重绘，逐项同步勾选状态，避免列表里还停在进入时的语言。
  for (const item of document.querySelectorAll('.language-menu mdui-menu-item')) {
    item.selected = item.value === language;
  }
}

// Open Graph 的 og:locale 取值，与壁纸生成器的 SEO 规则一致
const OG_LOCALES = {
  zh_hans: 'zh_CN', zh_meme: 'zh_CN', zh_hant: 'zh_TW', yue: 'yue_HK',
  lzh: 'lzh', lzh_hans: 'lzh_Hans', ja: 'ja_JP', ko: 'ko_KR',
  en_us: 'en_US', ru: 'ru_RU', id: 'id_ID', de: 'de_DE'
};

function setMetaContent(selector, value) {
  if (typeof value !== 'string' || value === '') return;
  const element = document.querySelector(selector);
  if (element) element.setAttribute('content', value);
}

function updatePageMeta(titleKey, descriptionKey) {
  document.documentElement.lang = locales[language];
  const title = titleKey ? `${t(titleKey)} - Minecraft(我的世界)MCNeko中文论坛` : '';
  const description = descriptionKey ? t(descriptionKey) : '';
  if (title) {
    // 标题结尾与壁纸生成器保持一致，统一带上站点署名后缀（og / twitter 标题同步）。
    document.title = title;
    setMetaContent('meta[property="og:title"]', title);
    setMetaContent('meta[name="twitter:title"]', title);
  }
  if (description) {
    setMetaContent('meta[name="description"]', description);
    setMetaContent('meta[property="og:description"]', description);
    setMetaContent('meta[name="twitter:description"]', description);
  }
  // 整组 SEO 元信息随语言同步，结构对齐壁纸生成器 / 成就生成器
  setMetaContent('meta[name="keywords"]', t('appKeywords'));
  setMetaContent('meta[property="og:site_name"]', t('appTitle'));
  setMetaContent('meta[property="og:locale"]', OG_LOCALES[language]);
  const structured = document.getElementById('structuredData');
  if (structured) {
    try {
      const data = JSON.parse(structured.textContent);
      data.name = t('appTitle');
      if (description) data.description = description;
      structured.textContent = JSON.stringify(data);
    } catch { /* JSON-LD 解析失败时保留静态内容 */ }
  }
}

// 页面级语言：加载主词典与目标语言译名，并负责 Cookie、语言菜单、标题/描述。
export function setupPageLanguage({ titleKey = '', descriptionKey = '' } = {}) {
  const change = async code => {
    if (code === language) return true;
    const changed = await setLanguage(code);
    if (changed === false) return false;
    saveLanguageCookie(code);
    syncLanguageParam(code);
    updateLanguageMenu();
    updatePageMeta(titleKey, descriptionKey);
    return true;
  };
  // 跟随其它标签页的切换：setLanguage 内部已刷新所有绑定文案，这里只补齐 URL、菜单与元信息。
  const follow = async code => {
    const changed = await setLanguage(code);
    if (changed === false) return;
    syncLanguageParam(code);
    updateLanguageMenu();
    updatePageMeta(titleKey, descriptionKey);
  };
  const ready = (async () => {
    const initial = languageFromURL() || readLanguageCookie() || matchLanguage(navigator.languages?.length ? navigator.languages : [navigator.language || '']);
    try {
      await setLanguage(initial);
    } catch {
      await setLanguage('zh_hans');
    }
    // 自动识别的结果也写回地址栏，刷新或分享时语言保持一致。
    syncLanguageParam(language);
    bindStaticText();
    updateLanguageMenu();
    updatePageMeta(titleKey, descriptionKey);
    watchSharedLanguage(follow);
  })();
  return { ready, change };
}
