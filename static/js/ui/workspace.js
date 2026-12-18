import { t, targetLanguageName } from '../i18n/i18n.js';
import { $, escapeHtml } from '../core/dom.js';
import { state, markUnsaved } from '../core/state.js';
import { BEDROCK_LANGUAGES, SOURCE_AUTO } from '../core/constants.js';
import { fileLabel } from '../lang/helpers.js';
import { bundleDefaultName, downloadResult, downloadBundle, downloadItem } from '../export/download.js';
import { translateSelected } from '../translate/engine.js';

// 加载中占位：在工作区里居中显示转圈动画 + 文案（大文件特别是世界数据库读取时用）
export function renderLoading(text) {
  const workspace = $('workspace');
  if (!workspace) return;
  workspace.innerHTML = `
    <div class="loading-state" role="status" aria-live="polite">
      <mdui-circular-progress class="spinner" aria-hidden="true"></mdui-circular-progress>
      <span>${escapeHtml(text)}</span>
    </div>`;
}

// 渲染当前文件到 workspace
export function renderWorkspace() {
  const workspace = $('workspace');
  const fileCount = $('file-count');

  if (!state.item) {
    workspace.innerHTML = '';
    fileCount.textContent = t('noFile');
    return;
  }
  
  const item = state.item;
  fileCount.textContent = item.name;
  
  if (item.kind === 'lang') {
    workspace.innerHTML = `
      <mdui-card variant="outlined" class="lang-card">
        <div class="card-title">
          <h2>${escapeHtml(fileLabel(item.name, item.language))}</h2>
          <div class="card-actions">
            <mdui-button variant="filled" data-action="translate">${escapeHtml(t('translate'))}</mdui-button>
            <mdui-button variant="outlined" data-action="download">${escapeHtml(t('downloadSource'))}</mdui-button>
          </div>
        </div>
        <div class="pairs-container">
          ${item.entries.filter(e => e.type === 'pair').map((e, i) => `
            <div class="pair-row">
              <code class="pair-key">${escapeHtml(e.key)}</code>
              <mdui-text-field class="pair-value" variant="outlined" data-index="${i}" value="${escapeHtml(e.value)}"></mdui-text-field>
            </div>
          `).join('')}
        </div>
      </mdui-card>
      ${item.translations.length ? `
        <mdui-card variant="outlined" class="results-card">
          <div class="card-title">
            <h2>${escapeHtml(t('translationResults', { count: item.translations.length }))}</h2>
            ${item.translations.length >= 2 ? `
              <div class="bundle-row">
                <mdui-text-field id="bundle-name" variant="outlined" label="${escapeHtml(t('bundleName'))}" value="${escapeHtml(bundleDefaultName(item.name))}"></mdui-text-field>
                <mdui-button id="bundle-download" variant="filled">${escapeHtml(t('bundleDownload'))}</mdui-button>
              </div>
            ` : ''}
          </div>
          <div class="results-list">
            ${item.translations.map((translation, i) => `
              <mdui-collapse class="result-block">
                <mdui-collapse-item value="result-${i}">
                  <div slot="header" class="result-summary">
                    <span class="result-lang">${escapeHtml(fileLabel(item.name, translation.lang))}</span>
                    <span class="result-actions">
                      <mdui-button variant="text" data-result-download="${i}">${escapeHtml(t('download'))}</mdui-button>
                      <mdui-button variant="text" data-result-delete="${i}">${escapeHtml(t('delete'))}</mdui-button>
                    </span>
                  </div>
                  <div class="pairs-container">
                    ${translation.entries.filter(e => e.type === 'pair').map((e, j) => `
                      <div class="pair-row">
                        <code class="pair-key">${escapeHtml(e.key)}</code>
                        <mdui-text-field class="pair-value" variant="outlined" data-result="${i}" data-index="${j}" value="${escapeHtml(e.value)}"></mdui-text-field>
                      </div>
                    `).join('')}
                  </div>
                </mdui-collapse-item>
              </mdui-collapse>
            `).join('')}
          </div>
        </mdui-card>
      ` : ''}
    `;
  } else {
    const parts = [];

    if (item.translations.length) {
      const list = item.translations.map((translation) => translation.lang).join(t('listSeparator'));
      parts.push(`<div class="scope-row muted">${escapeHtml(t('cachedList', { list }))}</div>`);
    }

    if (state.sourceLang === SOURCE_AUTO) {
      const detected = item.detectedSource || 'en_US';
      const name = targetLanguageName(detected) || BEDROCK_LANGUAGES[detected] || detected;
      parts.push(`<div class="scope-row muted">${escapeHtml(t('sourceAutoDetected', { name }))}</div>`);
    } else if (state.sourceLang) {
      const name = targetLanguageName(state.sourceLang) || BEDROCK_LANGUAGES[state.sourceLang];
      if (name) parts.push(`<div class="scope-row muted">${escapeHtml(t('sourceRow', { name }))}</div>`);
    }

    if (item.isWorld && item.worldName) {
      parts.push(`
        <div class="scope-row">
          <span>${escapeHtml(t('worldName', { name: item.worldName }))}</span>
        </div>
      `);
    }
    
    if (item.manifest) {
      parts.push(`
        <div class="scope-row">
          <span>${escapeHtml(t('packName', { name: item.manifest.name }))}</span>
        </div>
        <div class="scope-row">
          <span>${escapeHtml(t('packDescription', { name: item.manifest.description }))}</span>
        </div>
      `);
    }
    
    if (item.langFiles.length) {
      parts.push(`<div class="scope-row"><strong>${escapeHtml(t('langFilesSection', { count: item.langFiles.length }))}</strong></div>`);
      item.langFiles.forEach((lf) => {
        const pairCount = lf.entries.filter(e => e.type === 'pair').length;
        parts.push(`<div class="scope-row">• ${escapeHtml(t('langFileRow', { file: lf.name, count: pairCount }))}</div>`);
      });
    }
    
    if (item.dialogue.length) {
      parts.push(`<div class="scope-row"><strong>${escapeHtml(t('dialogueSection', { count: item.dialogue.length }))}</strong></div>`);
    }
    
    if (item.scripts.length) {
      const totalLiterals = item.scripts.reduce((sum, s) => sum + s.literals.length, 0);
      parts.push(`<div class="scope-row"><strong>${escapeHtml(t('scriptsSection', { count: totalLiterals }))}</strong></div>`);
    }

    // 世界深层文本（只读预览）：从世界数据库提取，仅展示，不参与翻译与导出
    if (item.worldTexts) {
      const wt = item.worldTexts;
      const total = wt.signs.length + wt.books.length + wt.names.length;
      parts.push(`<div class="scope-row"><strong>${escapeHtml(t('worldTextsTitle'))}</strong></div>`);
      if (!wt.found || !total) {
        parts.push(`<div class="scope-row muted">${escapeHtml(t('worldTextsEmpty'))}</div>`);
        if (wt.errors?.length) {
          parts.push(`<div class="scope-row danger">${escapeHtml(t('worldTextsError', { reason: wt.errors[0] }))}</div>`);
        }
      } else {
        parts.push(`<div class="scope-row muted">${escapeHtml(t('worldTextsHint'))}</div>`);
        const block = (key, list) => (list.length ? `
          <mdui-collapse class="result-block">
            <mdui-collapse-item value="${key}">
              <div slot="header" class="result-summary"><span class="result-lang">${escapeHtml(t(key, { count: list.length }))}</span></div>
              <div class="pairs-container">
                ${list.map((text) => `<div class="pair-row"><span class="pair-value readonly">${escapeHtml(text)}</span></div>`).join('')}
              </div>
            </mdui-collapse-item>
          </mdui-collapse>` : '');
        parts.push(block('worldTextsSigns', wt.signs));
        parts.push(block('worldTextsBooks', wt.books));
        parts.push(block('worldTextsNames', wt.names));
      }
    }

    workspace.innerHTML = `
      <mdui-card variant="outlined" class="archive-card">
        <div class="card-title">
          <h2>${escapeHtml(item.name)}</h2>
          <div class="card-actions">
            <mdui-button variant="filled" data-action="translate-download">${escapeHtml(t('translateDownload'))}</mdui-button>
          </div>
        </div>
        <div class="archive-summary">${parts.join('')}</div>
      </mdui-card>
    `;
  }
  
  // 绑定事件
  workspace.querySelectorAll('.pair-value').forEach(input => {
    input.addEventListener('input', () => {
      const index = parseInt(input.dataset.index);
      if (input.dataset.result !== undefined) {
        // 翻译结果编辑
        const t = item.translations[parseInt(input.dataset.result)];
        const pairEntries = t.entries.filter(e => e.type === 'pair');
        pairEntries[index].value = input.value;
      } else {
        const pairEntries = item.entries.filter(e => e.type === 'pair');
        pairEntries[index].value = input.value;
      }
      markUnsaved();
    });
  });

  // 翻译结果：单文件下载
  workspace.querySelectorAll('[data-result-download]').forEach(btn => {
    btn.addEventListener('click', (event) => { event.stopPropagation(); downloadResult(parseInt(btn.dataset.resultDownload)); });
  });

  // 翻译结果：删除
  workspace.querySelectorAll('[data-result-delete]').forEach(btn => {
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      item.translations.splice(parseInt(btn.dataset.resultDelete), 1);
      markUnsaved();
      renderWorkspace();
    });
  });

  // 多语言结果：打包下载
  workspace.querySelector('#bundle-download')?.addEventListener('click', () => {
    downloadBundle();
  });

  // 翻译按钮统一入口：翻译期间禁用并显示 loading，防重复点击（限频 3 秒/条，整包耗时较长）
  const runTranslate = async (btn, after) => {
    if (state.translating) return;
    state.translating = true;
    btn.loading = true;
    btn.disabled = true;
    try {
      const ok = await translateSelected();
      if (ok && after) await after();
    } finally {
      state.translating = false;
      renderWorkspace();  // 重建按钮，清掉 loading/disabled
    }
  };

  // 翻译：按当前选中的单一直接目标语言执行
  workspace.querySelectorAll('[data-action="translate"]').forEach(btn => {
    btn.addEventListener('click', () => runTranslate(btn));
  });

  // 非 .lang：翻译完成后直接下载已重建的资源包/世界包
  workspace.querySelectorAll('[data-action="translate-download"]').forEach(btn => {
    btn.addEventListener('click', () => runTranslate(btn, async () => {
      if (state.item?.kind !== 'lang') await downloadItem();
    }));
  });

  workspace.querySelector('[data-action="download"]')?.addEventListener('click', () => {
    downloadItem();
  });
}
