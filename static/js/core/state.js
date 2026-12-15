import { SERVICES } from './constants.js';

// 单文件模式：state.item 为当前打开的唯一文件（lang 语言文件 / archive 资源包与世界文件）
export const state = {
  item: null,
  hasUnsavedChanges: false,
  translating: false,
  options: { stripCodes: true },
  translateTarget: '',
  sourceLang: '',
  glossary: [],
  scope: { lang: true, manifest: true, signs: true, books: true, customNames: true, misc: true, npc: true, scripts: true, officialGlossary: true },
  service: 'client.edge'
};

// 翻译术语表（设置弹窗维护，localStorage 持久化）：翻译时原文术语强制替换为指定译文；读不到（隐身模式/Node 自检）就当空表
const loadGlossary = () => {
  try {
    const list = JSON.parse(localStorage.getItem('mc-lang-glossary') || '[]');
    return Array.isArray(list) ? list.filter((item) => item && typeof item.source === 'string' && typeof item.target === 'string') : [];
  } catch { return []; }
};
state.glossary = loadGlossary();
export const saveGlossary = () => { try { localStorage.setItem('mc-lang-glossary', JSON.stringify(state.glossary)); } catch {} };

// 翻译范围开关（设置弹窗维护，localStorage 持久化）：关闭的类型在翻译时整体跳过
const loadScope = () => {
  try {
    const saved = JSON.parse(localStorage.getItem('mc-lang-scope') || '{}');
    return { ...state.scope, ...(saved && typeof saved === 'object' ? saved : {}) };
  } catch { return { ...state.scope }; }
};
state.scope = loadScope();
export const saveScope = () => { try { localStorage.setItem('mc-lang-scope', JSON.stringify(state.scope)); } catch {} };

const loadService = () => {
  try { const saved = localStorage.getItem('mc-translate-service'); return SERVICES.includes(saved) ? saved : 'client.edge'; } catch { return 'client.edge'; }
};
export const applyService = () => window.translate?.service?.use?.(state.service);
export const saveService = () => { try { localStorage.setItem('mc-translate-service', state.service); } catch {} };
state.service = loadService();
applyService();

// 标记未保存修改
export const markUnsaved = () => {
  state.hasUnsavedChanges = true;
};
