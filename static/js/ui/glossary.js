import { t } from '../i18n/i18n.js';
import { $, escapeHtml } from '../core/dom.js';
import { state, saveGlossary } from '../core/state.js';
import { glossaryMatchersCache } from '../translate/glossary.js';

// 术语表编辑：原文 → 译文 行编辑器，实时保存到 localStorage
const glossaryList = $('glossary-list');
export const renderGlossary = () => {
  glossaryList.innerHTML = state.glossary.map((g, i) => `
    <div class="glossary-row">
      <mdui-text-field variant="outlined" data-g="${i}" data-f="source" value="${escapeHtml(g.source)}" placeholder="${escapeHtml(t('glossarySource'))}"></mdui-text-field>
      <span class="material-icons glossary-arrow" aria-hidden="true">arrow_forward</span>
      <mdui-text-field variant="outlined" data-g="${i}" data-f="target" value="${escapeHtml(g.target)}" placeholder="${escapeHtml(t('glossaryTarget'))}"></mdui-text-field>
      <mdui-button variant="text" icon data-glossary-del="${i}"><span class="material-icons" aria-hidden="true">delete</span></mdui-button>
    </div>
  `).join('');
  glossaryList.querySelectorAll('mdui-text-field').forEach(input => {
    input.addEventListener('change', () => {
      state.glossary[+input.dataset.g][input.dataset.f] = input.value;
      saveGlossary();
      glossaryMatchersCache.clear();
    });
  });
  glossaryList.querySelectorAll('[data-glossary-del]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.glossary.splice(+btn.dataset.glossaryDel, 1);
      saveGlossary();
      renderGlossary();
      glossaryMatchersCache.clear();
    });
  });
};
$('glossary-add').addEventListener('click', () => {
  state.glossary.push({ source: '', target: '' });
  renderGlossary();
});
