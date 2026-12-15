import { t, targetLanguageName } from '../i18n/i18n.js';
import { BEDROCK_LANGUAGES, LANGUAGE_ALIASES, RECOGNIZED_SOURCES, SOURCE_AUTO } from '../core/constants.js';
import { state } from '../core/state.js';
import { escapeHtml } from '../core/dom.js';

export const languageMenuItems = () => Object.keys(BEDROCK_LANGUAGES).map((code) => `<mdui-menu-item value="${code}">${code} · ${escapeHtml(targetLanguageName(code) || BEDROCK_LANGUAGES[code])}</mdui-menu-item>`).join('');
export const normalizeLanguage = (code) => LANGUAGE_ALIASES[code] || code;
export const fileLabel = (fileName, language) => {
  const code = normalizeLanguage(language);
  const name = targetLanguageName(code) || BEDROCK_LANGUAGES[code];
  return language && name ? t('fileLabel', { file: fileName, name }) : String(fileName);
};

export function detectSourceLanguage(texts) {
  const sample = (Array.isArray(texts) ? texts : [texts]).filter((text) => typeof text === 'string' && text.trim()).join('\n').slice(0, 4000);
  if (!sample) return 'en_US';
  try {
    const name = window.translate?.language?.recognition?.(sample)?.languageName;
    return RECOGNIZED_SOURCES[name] || 'en_US';
  } catch { return 'en_US'; }
}
// 自动识别取样：世界名称、语言文件、NPC 对话、脚本与世界深层文本
export function sourceSampleTexts(item) {
  const list = [item.worldName, item.manifest?.name, item.manifest?.description];
  for (const lf of item.langFiles || []) for (const e of lf.entries) if (e.type === 'pair') list.push(e.value);
  for (const d of item.dialogue || []) list.push(d.value);
  for (const s of item.scripts || []) for (const lit of s.literals) list.push(lit.value);
  const wt = item.worldTexts;
  if (wt) list.push(...wt.signs, ...wt.books, ...wt.names);
  return list;
}
// 源语言可选项：.lang 自定义任选 29 种；mcpack/mcaddon 只列包内实际存在的语言（≤1 项时隐藏下拉）；世界可手动选或自动识别
export function sourceConfigFor(item) {
  if (!item) return { options: [], value: '' };
  const codes = Object.keys(BEDROCK_LANGUAGES);
  if (item.kind === 'lang') {
    const inferred = normalizeLanguage(item.language || '');
    return { options: codes, value: BEDROCK_LANGUAGES[inferred] ? inferred : 'en_US' };
  }
  if (item.isWorld) return { options: [SOURCE_AUTO, ...codes], value: SOURCE_AUTO };
  const actual = [...new Set(item.langFiles.map((lf) => normalizeLanguage(lf.language)).filter((code) => BEDROCK_LANGUAGES[code]))];
  return { options: actual, value: actual.includes('en_US') ? 'en_US' : actual[0] || 'en_US' };
}
// 翻译时的源语言：手动选择直接用；'auto' 按文本现场识别
export function currentSourceFor(item) {
  if (state.sourceLang && state.sourceLang !== SOURCE_AUTO) return normalizeLanguage(state.sourceLang);
  if (item.kind === 'lang') return detectSourceLanguage(item.entries.filter((e) => e.type === 'pair').map((e) => e.value));
  return detectSourceLanguage(sourceSampleTexts(item));
}
