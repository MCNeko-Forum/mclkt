import { t, targetLanguageName } from '../i18n/i18n.js';
import { $, escapeHtml } from '../core/dom.js';
import { state } from '../core/state.js';
import { BEDROCK_LANGUAGES, SOURCE_AUTO } from '../core/constants.js';
import { languageMenuItems, sourceConfigFor } from '../lang/helpers.js';
import { renderWorkspace } from './workspace.js';

// 目标语言单选（默认系统语言，对应基岩版语言码；匹配不到回退 zh_CN）
const systemLang = () => {
  const nav = String(navigator.language || 'zh-CN').replace('-', '_');
  if (BEDROCK_LANGUAGES[nav]) return nav;
  return Object.keys(BEDROCK_LANGUAGES).find(code => code.split('_')[0] === nav.split('_')[0]) || 'zh_CN';
};
state.targetLang = systemLang();
const targetSelect = $('target-lang');
// 目标语言下拉：29 种语言名随界面语言切换，重建后保持当前选择
export const renderTargetSelect = () => {
  targetSelect.innerHTML = languageMenuItems();
  targetSelect.value = state.targetLang;
  targetSelect.label = t('targetLanguageLabel');
  targetSelect.requestUpdate?.();
};
targetSelect.addEventListener('change', () => { state.targetLang = targetSelect.value; });

// 源语言下拉：.lang 可任选 29 种；mcpack/mcaddon 只列包内实际存在的语言（单一选项或没有时隐藏）；世界可手动选或自动识别
const sourceSelect = $('source-lang');
export const renderSourceSelect = () => {
  const config = sourceConfigFor(state.item);
  const show = config.options.length > 1;
  sourceSelect.style.display = show ? '' : 'none';
  if (!show) {
    if (state.item) state.sourceLang = config.value;
    sourceSelect.innerHTML = '';
    sourceSelect.value = '';
    return;
  }
  sourceSelect.innerHTML = config.options.map((code) => `<mdui-menu-item value="${code}">${escapeHtml(code === SOURCE_AUTO ? t('sourceAuto') : `${code} · ${targetLanguageName(code) || BEDROCK_LANGUAGES[code]}`)}</mdui-menu-item>`).join('');
  if (!config.options.includes(state.sourceLang)) state.sourceLang = config.value;
  sourceSelect.value = state.sourceLang;
  sourceSelect.label = t('sourceLanguageLabel');
  sourceSelect.requestUpdate?.();
};
sourceSelect.addEventListener('change', () => { state.sourceLang = sourceSelect.value; renderWorkspace(); });
renderSourceSelect();
