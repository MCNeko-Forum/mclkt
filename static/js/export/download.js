import { t } from '../i18n/i18n.js';
import { state } from '../core/state.js';
import { snackbar } from '../core/dom.js';
import { normalizeLanguage } from '../lang/helpers.js';
import { stripExt, exportLangText } from '../load/parse-text.js';
import { buildLevelDat } from '../load/leveldat.js';

// 翻译结果文件名：源文件名为语言码格式（en_US.lang）时直接替换语言码，否则在原名后追加
export const langResultName = (sourceName, lang) => {
  const ext = /\.txt$/i.test(sourceName) ? 'txt' : 'lang';
  if (/^[a-z]{2,3}(?:[_-][a-z0-9]{2,4})?\.(?:lang|txt)$/i.test(sourceName)) return `${lang}.${ext}`;
  const dot = sourceName.lastIndexOf('.');
  const base = dot > 0 ? sourceName.slice(0, dot) : sourceName;
  return `${base}_${lang}.${ext}`;
};

// 包内语言文件输出路径：目录保持不变，文件名按单文件下载规则替换/追加语言码（texts/en_US.lang → texts/zh_CN.lang）
export const langResultPath = (path, lang) => {
  const slash = path.lastIndexOf('/');
  return (slash >= 0 ? path.slice(0, slash + 1) : '') + langResultName(path.slice(slash + 1), lang);
};

// 打包下载默认文件名：原名_translations
export const bundleDefaultName = (sourceName) => {
  const dot = sourceName.lastIndexOf('.');
  const base = dot > 0 ? sourceName.slice(0, dot) : sourceName;
  return `${base}_translations`;
};

// 下载单个语言翻译结果（.lang 文件）
export function downloadResult(i) {
  const item = state.item;
  const t = item.translations[i];
  if (!t) return;
  const blob = new Blob([exportLangText(t.entries)], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = langResultName(item.name, t.lang);
  a.click();
  URL.revokeObjectURL(url);
}

// 多语言结果打包下载（.zip，文件名固定加 .zip 后缀）
export async function downloadBundle() {
  const item = state.item;
  if (!item?.translations.length) return;
  const zip = new JSZip();
  for (const t of item.translations) {
    zip.file(langResultName(item.name, t.lang), exportLangText(t.entries));
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const raw = document.getElementById('bundle-name')?.value?.trim() || bundleDefaultName(item.name);
  const name = `${stripExt(raw) || bundleDefaultName(item.name)}.zip`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export async function downloadItem() {
  if (!state.item) return;
  
  const item = state.item;
  
  if (item.kind === 'lang') {
    // 直接下载 .lang 文件
    const text = exportLangText(item.entries);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = item.name;
    a.click();
    URL.revokeObjectURL(url);
    state.hasUnsavedChanges = false;
  } else {
    // 每种已翻译语言各重建一个包并下载，文件名追加语言码；未翻译（如全部选了保留）时提示
    if (!item.translations.length) {
      snackbar(t('translateFirst'));
      return;
    }
    const dot = item.name.lastIndexOf('.');
    const base = item.name.slice(0, dot);
    const ext = item.name.slice(dot);
    for (const snap of item.translations) {
      const blob = await buildArchiveBlob(snap);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${base}_${snap.lang}${ext}`;
      a.click();
      URL.revokeObjectURL(url);
    }
    state.hasUnsavedChanges = false;
  }
}

// 按某语言的译文快照，从上传时的原始字节重建压缩包：解析出的原文永不被改写，缓存可重复使用
export async function buildArchiveBlob(snap) {
  const item = state.item;
  const zip = await JSZip.loadAsync(item.rawBytes);

  // 世界名称：level.dat 的 LevelName 与 levelname.txt 共用同一译名（levelname.txt 存在才重写）
  if (snap.worldName && item.isWorld && item.levelDatParsed) {
    zip.file('level.dat', await buildLevelDat(item.levelDatParsed, snap.worldName));
    if (item.levelNameTxt !== null) zip.file('levelname.txt', snap.worldName + '\n');
  }

  // manifest.json
  if (snap.manifest) {
    const entry = zip.file('manifest.json');
    if (entry) {
      const obj = JSON.parse(await entry.async('text'));
      obj.header.name = snap.manifest.name;
      obj.header.description = snap.manifest.description;
      zip.file('manifest.json', JSON.stringify(obj, null, 2));
    }
  }

  // 语言文件（保留注释/空行）：译文写入目标语言文件（texts/en_US.lang → texts/zh_CN.lang），
  // 源文件本身是目标语言时原路径覆盖；原语言文件保留不动（包内可同时支持多种语言）
  // ponytail: 多个非目标语言文件同译时输出路径冲突、后写覆盖先写——基岩包惯例每种语言只有一个文件，极少遇到
  for (const lf of snap.langFiles) {
    const outPath = normalizeLanguage(lf.language) === snap.lang ? lf.path : langResultPath(lf.path, snap.lang);
    zip.file(outPath, exportLangText(lf.entries));
  }

  // languages.json：游戏语言菜单依赖它识别新语言文件，登记目标语言；包内缺失时新建
  // 格式为语言码数组（["en_US","zh_CN"]），每个 texts 目录各写一份，与语言文件同目录
  // （mcaddon 为 {包文件夹名}/texts/languages.json，不能落到压缩包根目录）
  if (snap.langFiles.length) {
    const textsDirs = new Set(snap.langFiles.map((lf) => lf.path.slice(0, lf.path.lastIndexOf('/') + 1)));
    for (const dir of textsDirs) {
      const target = `${dir}languages.json`;
      // 大小写不敏感匹配已有 languages.json，保留原文件名写回
      const entry = Object.values(zip.files).find((f) => !f.dir && f.name.toLowerCase() === target.toLowerCase());
      let langs = [];
      if (entry) {
        try {
          const parsed = JSON.parse(await entry.async('text'));
          if (Array.isArray(parsed)) langs = parsed.filter((code) => typeof code === 'string');
          else if (parsed && typeof parsed === 'object') langs = Object.keys(parsed); // 兼容旧版误写的对象格式
        } catch {}
      }
      if (!langs.some((code) => normalizeLanguage(code) === snap.lang)) langs.push(snap.lang);
      zip.file(entry ? entry.name : target, JSON.stringify(langs, null, 2));
    }
  }

  // NPC 对话（field 定位 npc_name / text / button_N）
  for (const d of snap.dialogue) {
    const entry = zip.file(d.path);
    if (!entry) continue;
    const obj = JSON.parse(await entry.async('text'));
    const scene = obj['minecraft:npc_dialogue']?.scenes?.[d.sceneIndex];
    if (!scene) continue;
    if (d.field === 'npc_name') scene.npc_name = d.value;
    else if (d.field === 'text') scene.text = d.value;
    else if (d.field.startsWith('button_')) {
      const btn = scene.buttons?.[Number(d.field.slice(7))];
      if (btn) btn.name = d.value;
    }
    zip.file(d.path, JSON.stringify(obj, null, 2));
  }

  // 脚本字符串字面量（倒序替换避免位置偏移）
  for (const script of snap.scripts) {
    const entry = zip.file(script.path);
    if (!entry) continue;
    let code = await entry.async('text');
    for (const lit of [...script.literals].sort((a, b) => b.start - a.start)) {
      if (!lit.translated) continue;
      const quote = code[lit.start];
      code = code.slice(0, lit.start) + quote + lit.translated + quote + code.slice(lit.end);
    }
    zip.file(script.path, code);
  }

  // 世界深层文本：把译文写回世界数据库（追加日志写入，只替换命中的字符串字段，其余字节原样保留）
  if (snap.worldTexts && snap.worldTexts.length) {
    const worldModule = await import('../world/worldtext.js');
    const writeModule = await import('../world/worldwrite.js');
    const files = await worldModule.readWorldDatabaseFiles(zip);
    const replacements = new Map(snap.worldTexts.map((pair) => [pair.oldText, pair.newText]));
    const { files: nextFiles, changed } = await writeModule.rewriteWorldTexts(files, replacements);
    if (changed) {
      for (const [name, bytes] of nextFiles) {
        if (bytes === files.get(name)) continue;
        const path = worldModule.dbEntryPath(zip, name);
        if (path) zip.file(path, bytes);
      }
    }
  }

  return zip.generateAsync({ type: 'blob' });
}
