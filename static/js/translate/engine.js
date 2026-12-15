import { t, targetLanguageName } from '../i18n/i18n.js';
import { $, snackbar, escapeHtml } from '../core/dom.js';
import { state, markUnsaved } from '../core/state.js';
import { BEDROCK_LANGUAGES, SOURCE_AUTO, TRANSLATE_LANGUAGES } from '../core/constants.js';
import { normalizeLanguage, currentSourceFor } from '../lang/helpers.js';
import { getGlossaryMatchers } from './glossary.js';
import { renderWorkspace } from '../ui/workspace.js';

// 按当前选中的单一直接目标语言翻译；mcpack/mcaddon 已含对应语言文件时先确认是否保留
export async function translateSelected() {
  const item = state.item;
  const langs = [state.targetLang].filter(Boolean);
  if (!langs.length) {
    snackbar(t('selectTargetFirst'));
    return false;
  }

  // 本次会话已翻译过的语言直接复用缓存结果，不再请求翻译服务；源语言变了则不复用（旧译文基于旧源语言）
  const source = currentSourceFor(item);
  const cached = new Set(item.translations.filter(t => (t.source || 'en_US') === source).map(t => t.lang));
  let keep = new Set();
  const isPack = item.kind === 'archive' && ['mcpack', 'mcaddon'].includes(item.extension);
  if (isPack) {
    const packLangs = new Set(item.langFiles.map(lf => normalizeLanguage(lf.language)).filter(Boolean));
    const existing = langs.filter(lang => !cached.has(lang) && packLangs.has(lang));
    if (existing.length) {
      const confirmed = await confirmExistingLanguages(existing);
      if (confirmed === null) return false;  // 取消整个翻译
      keep = confirmed;  // 勾选保留的语言跳过翻译，未勾选的覆盖重翻
    }
  }

  const pending = langs.filter((lang) => !cached.has(lang) && !keep.has(lang));
  if (pending.length) {
    const list = pending.map((lang) => targetLanguageName(lang) || lang).join(t('listSeparator'));
    snackbar(t('translatingTo', { list }));
  }
  for (const lang of pending) {
    await translateItem(lang);
  }
  return true;
}

// 已存在语言确认弹窗：勾选=保留现有文件（跳过翻译），取消=终止翻译；返回保留 Set 或 null
function confirmExistingLanguages(existing) {
  const dialog = $('lang-confirm-dialog');
  const list = $('lang-confirm-list');
  list.innerHTML = `
    <p class="muted">${escapeHtml(t('existingHint'))}</p>
    ${existing.map(lang => `
      <div class="scope-row">
        <span>${lang} · ${escapeHtml(targetLanguageName(lang) || BEDROCK_LANGUAGES[lang] || '')}</span>
        <mdui-checkbox data-lang="${lang}" checked></mdui-checkbox>
      </div>
    `).join('')}
  `;
  dialog.open = true;
  return new Promise(resolve => {
    const ok = () => {
      dialog.open = false;
      resolve(new Set([...list.querySelectorAll('mdui-checkbox')].filter(cb => cb.checked).map(cb => cb.dataset.lang)));
    };
    const cancel = () => { dialog.open = false; resolve(null); };
    $('lang-confirm-ok').addEventListener('click', ok, { once: true });
    $('lang-confirm-cancel').addEventListener('click', cancel, { once: true });
    dialog.addEventListener('close', cancel, { once: true });
  });
}

// xnx3/translate 浏览器直连批量翻译，无需后端
// 返回与入参等长的结果数组；请求失败该批返回 null（调用方保留原文）
const clientTranslate = (texts, toLang, fromLang) => new Promise((resolve) => {
  const from = fromLang || 'english';
  // 两条路径的成功回调入参同为 { result: 1, text: [译文数组] }
  const onOk = (data) => resolve(data && data.result === 1 ? (data.text || []) : null);
  const onErr = () => resolve(null);
  if (state.service === 'client.edge') {
    // 直调 edge 服务，绕过 translate.request.post 开头的 getUrl 连通性测速——
    // 那会对 api.translate.zvo.cn 发 connectTest.json，zvo.cn 连不上时无限循环探测，表现为"一直请求、翻译不动"
    translate.service.edge.translate(
      translate.request.api.translate,
      { from, to: toLang, text: encodeURIComponent(JSON.stringify(texts)) },
      onOk, onErr
    );
  } else {
    translate.request.translateText({ texts, from, to: toLang }, onOk, onErr);
  }
});
// 翻译服务限频：1 请求 / 3 秒
const TRANSLATE_INTERVAL = 3000;
let lastTranslateAt = 0;

// 批量翻译：prepare（§码占位 + 术语表）→ 分批直连请求 → 回填 → 还原/丢弃格式码
// translate.js 单次请求上限 900 条 / 4 万字符；按 200 条 / 3 万字符分批（实测 edge 服务稳定承受），
// 批数少了限频等待的绝对次数也随之减少，大文件翻译速度约提升 4 倍
async function translateTexts(texts, targetLang, onProgress, sourceLang = 'en_US') {
  // 源语言与目标语言相同则无需请求（世界自动识别命中目标语言时避免空转接口）
  if (normalizeLanguage(sourceLang) === normalizeLanguage(targetLang)) return texts.slice();
  const matchers = getGlossaryMatchers(targetLang, sourceLang);
  const prepared = texts.map((text) => {
    if (!text || !text.trim()) return { text, codes: null };
    const codes = [];
    let result = String(text).replace(/§[0-9a-fk-or]/gi, (m) => { codes.push(m); return '\uE000'; });
    for (const { regex, replacement } of matchers) {
      result = result.replace(regex, replacement);
    }
    return { text: result, codes };
  });

  // 需要请求的子集（空文本原样返回，不进请求）；批次存 jobs 下标，便于结果写回
  const jobs = prepared.filter((p) => p.codes !== null);
  if (jobs.length && state.service !== 'none') {
    const batches = [];
    let cur = [];
    let chars = 0;
    jobs.forEach((job, ji) => {
      if (cur.length >= 200 || chars + job.text.length > 30000) {
        batches.push(cur);
        cur = [];
        chars = 0;
      }
      cur.push(ji);
      chars += job.text.length;
    });
    if (cur.length) batches.push(cur);

    let doneJobs = 0;
    for (const idxs of batches) {
      const wait = TRANSLATE_INTERVAL - (Date.now() - lastTranslateAt);
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      lastTranslateAt = Date.now();
      const results = await clientTranslate(idxs.map((ji) => jobs[ji].text), TRANSLATE_LANGUAGES[targetLang] || targetLang, TRANSLATE_LANGUAGES[sourceLang] || 'english');
      if (results) {
        idxs.forEach((ji, i) => { jobs[ji].text = results[i] || jobs[ji].text; });
      } else {
        console.error('Translation batch failed:', idxs.length, 'texts');
      }
      doneJobs += idxs.length;
      onProgress?.(doneJobs, jobs.length);
    }
  }

  // 回填：占位符还原（stripCodes 开启则丢弃格式码）
  let jobIdx = 0;
  return prepared.map((p) => {
    if (p.codes === null) return p.text;
    let result = jobs[jobIdx++].text;
    let i = 0;
    return result.replace(/\uE000/g, () => (state.options.stripCodes ? '' : p.codes[i++] || ''));
  });
}

export async function translateItem(targetLang) {
  if (!state.item) return;

  const item = state.item;

  if (item.kind === 'lang') {
    // 翻译 .lang 文件：原文保留，每种目标语言生成一份独立翻译结果（整文件一次批量请求）
    if (!state.scope.lang) return;

    const resultEntries = item.entries.map((e) => ({ ...e }));
    const pairs = resultEntries.filter((e) => e.type === 'pair');
    const source = currentSourceFor(item);
    const translated = await translateTexts(pairs.map((e) => e.value), targetLang,
      (done, total) => snackbar(t('translatingProgress', { done, total })), source);
    pairs.forEach((e, i) => { e.value = translated[i]; });

    // 同语言重复翻译时替换旧结果
    const existing = item.translations.findIndex(t => t.lang === targetLang);
    if (existing >= 0) item.translations[existing] = { lang: targetLang, source, entries: resultEntries };
    else item.translations.push({ lang: targetLang, source, entries: resultEntries });

    markUnsaved();
    renderWorkspace();
  } else {
    // 翻译压缩包内容：原文永不原地改写，每语言生成一份独立译文快照存入 item.translations
    // 全部文本汇总成一次批量请求，译完统一回填
    const snap = { lang: targetLang, worldName: null, manifest: null, langFiles: [], dialogue: [], scripts: [], worldTexts: null };
    const texts = [];
    const add = (text) => texts.push(text) - 1;

    // 源语言：世界自动识别（并把结果记到 item 上供界面显示）；mcpack/mcaddon 用选中的包内语言
    const source = currentSourceFor(item);
    if (state.sourceLang === SOURCE_AUTO) item.detectedSource = source;

    // 世界名称（杂项：level.dat 的 LevelName 与 levelname.txt 共用同一译名）
    if (state.scope.misc && item.isWorld && item.levelDatParsed) {
      snap.worldName = add(item.levelDatParsed.oldName);
    }

    // manifest.json
    if (state.scope.manifest && item.manifest) {
      snap.manifest = { name: add(item.manifest.name), description: add(item.manifest.description) };
    }

    // 语言文件（包内多种语言文件时只翻译选中的源语言文件，其余原样保留）
    if (state.scope.lang) {
      const actualLangs = item.langFiles.map((lf) => normalizeLanguage(lf.language)).filter((code) => BEDROCK_LANGUAGES[code]);
      const langFiles = actualLangs.includes(source) ? item.langFiles.filter((lf) => normalizeLanguage(lf.language) === source) : item.langFiles;
      for (const lf of langFiles) {
        const entries = lf.entries.map((e) => {
          if (e.type !== 'pair') return { ...e };
          return { ...e, _idx: add(e.value) };
        });
        snap.langFiles.push({ path: lf.path, entries });
      }
    }

    // NPC 对话
    if (state.scope.npc) {
      for (const d of item.dialogue) {
        snap.dialogue.push({ ...d, _idx: add(d.value) });
      }
    }

    // 脚本字面量
    if (state.scope.scripts) {
      for (const script of item.scripts) {
        snap.scripts.push({ path: script.path, literals: script.literals.map((lit) => ({ ...lit, _idx: add(lit.value) })) });
      }
    }

    // 世界深层文本（告示牌 / 书 / 自定义名称）：一起批量翻译，导出时写回世界数据库
    if (item.worldTexts && item.worldTexts.found) {
      const pairs = [];
      const collect = (list, enabled) => {
        if (!enabled) return;
        for (const text of list) pairs.push({ oldText: text, index: add(text) });
      };
      collect(item.worldTexts.signs, state.scope.signs);
      collect(item.worldTexts.books, state.scope.books);
      collect(item.worldTexts.names, state.scope.customNames);
      if (pairs.length) snap.worldTexts = pairs;
    }

    const translated = await translateTexts(texts, targetLang,
      (done, total) => snackbar(t('translatingProgress', { done, total })), source);
    const pick = (idx) => translated[idx];

    if (snap.worldName !== null) snap.worldName = pick(snap.worldName);
    if (snap.manifest) snap.manifest = { name: pick(snap.manifest.name), description: pick(snap.manifest.description) };
    for (const lf of snap.langFiles) {
      for (const e of lf.entries) {
        if (e._idx !== undefined) { e.value = pick(e._idx); delete e._idx; }
      }
    }
    for (const d of snap.dialogue) { d.value = pick(d._idx); delete d._idx; }
    for (const script of snap.scripts) {
      for (const lit of script.literals) { lit.translated = pick(lit._idx); delete lit._idx; }
    }
    if (snap.worldTexts) {
      snap.worldTexts = snap.worldTexts
        .map((pair) => ({ oldText: pair.oldText, newText: pick(pair.index) }))
        .filter((pair) => pair.newText && pair.newText !== pair.oldText);
    }

    item.translations = item.translations.filter((t) => t.lang !== targetLang);
    item.translations.push({ ...snap, source });
    markUnsaved();
    renderWorkspace();
  }
}
