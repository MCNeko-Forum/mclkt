import { state } from '../core/state.js';

// 术语匹配器缓存：按 源语言:目标语言 组合缓存
export const glossaryMatchersCache = new Map();
const CJK_RE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
const escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// 拉丁/西里尔等有词边界的语言用 Unicode 字母数字边界（不用后行断言，兼容 Safari 14.1）；中日韩无空格语言直接子串匹配
const termMatcher = (term, replacement) => {
  const escaped = escapeRegExp(term);
  if (CJK_RE.test(term[0]) || CJK_RE.test(term[term.length - 1])) {
    return { regex: new RegExp(escaped, 'giu'), replacement, length: term.length };
  }
  return {
    regex: new RegExp(`(^|[^\\p{L}\\p{N}_])${escaped}(?=$|[^\\p{L}\\p{N}_])`, 'giu'),
    replacement: `$1${String(replacement).replace(/\$/g, '$$$$')}`,
    length: term.length,
  };
};

export function getGlossaryMatchers(targetLang, sourceLang = 'en_US') {
  const cacheKey = `${sourceLang}:${targetLang}`;
  if (glossaryMatchersCache.has(cacheKey)) return glossaryMatchersCache.get(cacheKey);

  const matchers = [];
  // 自定义术语优先于官方术语
  const customMatchers = [];
  for (const item of state.glossary) {
    const from = item.source;
    const to = item.target;
    if (!from || !to) continue;
    customMatchers.push(termMatcher(from, to));
  }
  customMatchers.sort((a, b) => b.length - a.length);
  matchers.push(...customMatchers);

  // 官方术语表按语言列存放：直接取 源语言列 → 目标语言列，29 种语言两两可查
  const official = state.scope.officialGlossary ? window.OFFICIAL_GLOSSARY : null;
  const languages = Array.isArray(official?.languages) ? official.languages : [];
  const entries = Array.isArray(official?.entries) ? official.entries : [];
  const sourceIndex = languages.indexOf(sourceLang);
  const targetIndex = languages.indexOf(targetLang);
  if (sourceIndex >= 0 && targetIndex >= 0 && sourceIndex !== targetIndex) {
    const officialMatchers = [];
    const seen = new Set();
    for (const row of entries) {
      const from = row[sourceIndex];
      const to = row[targetIndex];
      if (!from || !to || from === to || seen.has(from)) continue;
      seen.add(from);
      officialMatchers.push(termMatcher(from, to));
    }
    // 长词优先，避免 "Diamond" 先于 "Diamond Sword" 命中把长术语拆坏
    officialMatchers.sort((a, b) => b.length - a.length);
    matchers.push(...officialMatchers);
  }

  glossaryMatchersCache.set(cacheKey, matchers);
  return matchers;
}
