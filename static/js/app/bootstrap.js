import { t, onLanguageChange } from '../i18n/i18n.js';
import { languageReady } from '../i18n/language.js';
import { $ } from '../core/dom.js';
import { state, saveService, applyService, saveScope } from '../core/state.js';
import { sourceConfigFor } from '../lang/helpers.js';
import { loadFile } from '../load/file.js';
import { glossaryMatchersCache } from '../translate/glossary.js';
import { renderWorkspace, renderLoading } from '../ui/workspace.js';
import { renderTargetSelect, renderSourceSelect } from '../ui/selects.js';
import { renderGlossary } from '../ui/glossary.js';

// Part 6: 上传处理 ==========================================

// 文件上传事件
$('file-input').addEventListener('change', async (e) => {
  const files = Array.from(e.target.files || []);
  if (!files.length) return;
  
  const file = files[0];
  
  // 如果已有文件，显示覆盖确认弹窗
  if (state.item) {
    const dialog = $('overwrite-dialog');
    const overwriteText = $('overwrite-text');
    overwriteText.textContent = state.hasUnsavedChanges
      ? t('overwriteBodyUnsaved', { name: state.item.name })
      : t('overwriteBody', { name: state.item.name });
    
    dialog.open = true;
    
    // 等待用户选择
    const result = await new Promise(resolve => {
      const confirm = () => {
        dialog.open = false;
        resolve(true);
      };
      const cancel = () => {
        dialog.open = false;
        resolve(false);
      };
      
      $('overwrite-confirm').addEventListener('click', confirm, { once: true });
      $('overwrite-cancel').addEventListener('click', cancel, { once: true });
      dialog.addEventListener('close', () => resolve(false), { once: true });
    });
    
    if (!result) {
      e.target.value = '';
      return;
    }
  }
  
  // 加载新文件
  try {
    renderLoading(t('loading'));
    // 先让加载态完成一帧绘制，再开始解析（世界数据库读取是重活）
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
    state.item = await loadFile(file);
    state.sourceLang = sourceConfigFor(state.item).value;
    renderSourceSelect();
    state.hasUnsavedChanges = false;
    renderWorkspace();
  } catch (err) {
    console.error('Load error:', err);
    renderWorkspace();
    alert(t('loadFailed', { reason: err.message }));
  }
  
  e.target.value = '';
});

// 上传按钮点击
$('file-pick').addEventListener('click', () => {
  $('file-input').click();
});

// 设置弹窗开关
$('settings-toggle').addEventListener('click', () => { $('settings-dialog').open = true; });
$('settings-close').addEventListener('click', () => { $('settings-dialog').open = false; });

// Part 7: 未保存提示 ==========================================

window.addEventListener('beforeunload', (e) => {
  if (state.hasUnsavedChanges) {
    e.preventDefault();
    e.returnValue = '';
  }
});

// Part 8: 设置页事件绑定 ==========================================

// 翻译服务选择（mdui-radio-group 的 change 事件）
$('service-choice').addEventListener('change', (e) => {
  state.service = e.target.value;
  saveService();
  applyService();
});

// 翻译范围开关（统一 data-scope 绑定并初始化；disabled 开关不可交互，无需处理）
document.querySelectorAll('[data-scope]').forEach(sw => {
  sw.checked = state.scope[sw.dataset.scope];
  sw.addEventListener('change', () => {
    state.scope[sw.dataset.scope] = sw.checked;
    saveScope();
    if (sw.dataset.scope === 'officialGlossary') glossaryMatchersCache.clear();
  });
});

// Tab 切换由 mdui-tabs 自动同步 panel 的 active 属性，无需手动绑定

// Part 9: 初始化 ==========================================

// 初始化设置页状态（scope 开关已在 data-scope 绑定循环中初始化）
$('service-choice').value = state.service;

// 语言资源就绪后再渲染：目标语言下拉与工作区文案都依赖当前界面语言
const refreshForLanguage = () => {
  renderTargetSelect();
  renderSourceSelect();
  renderGlossary();
  renderWorkspace();
};
languageReady.catch(() => {}).then(refreshForLanguage);
onLanguageChange(() => refreshForLanguage());

// 浏览器自带的整页翻译会把图标字体的连字文本（translate、settings）当成正文翻译，
// 图标就变成了一串单词。给图标元素标上 translate="no" 与 notranslate，
// Chrome 内置翻译和 Google 翻译小工具都会跳过；脚本动态插入的图标用 MutationObserver 补齐。
const ICON_SELECTOR = '.material-icons,.material-icons-round,.material-icons-outlined,.material-icons-sharp,.material-symbols-outlined,.material-symbols-rounded,.material-symbols-sharp';
const markIcons = root => {
  for (const icon of root.querySelectorAll?.(ICON_SELECTOR) || []) {
    if (!icon.hasAttribute('translate')) icon.setAttribute('translate', 'no');
    icon.classList.add('notranslate');
  }
};
markIcons(document);
new MutationObserver(records => {
  for (const record of records) {
    for (const node of record.addedNodes) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      if (node.matches?.(ICON_SELECTOR)) {
        node.setAttribute('translate', 'no');
        node.classList.add('notranslate');
      }
      markIcons(node);
    }
  }
}).observe(document.documentElement, { childList: true, subtree: true });
