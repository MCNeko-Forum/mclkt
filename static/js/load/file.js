import { parseLangText, inferLanguage, archiveExtOf } from './parse-text.js';
import { parseLevelDat } from './leveldat.js';
import { parseDialogues, extractScriptLiterals } from './dialogues.js';
import { detectSourceLanguage, sourceSampleTexts } from '../lang/helpers.js';

// 加载单个文件：.lang/.txt → lang 项；.mcpack/.mcaddon/.zip/.mcworld/.mctemplate → archive 项
export async function loadFile(file) {
  const name = file.name;
  const isLang = /\.(lang|txt)$/i.test(name);
  
  if (isLang) {
    const text = await file.text();
    const entries = parseLangText(text);
    const language = inferLanguage(name);
    return {
      kind: 'lang',
      name,
      language,
      entries,
      translations: [],
      sourceFile: name
    };
  }
  
  const bytes = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(bytes);
  
  // 检测是否为世界文件（含 level.dat）
  const levelDatEntry = zip.file('level.dat');
  const isWorld = !!levelDatEntry;
  
  let worldName = null;
  let levelDatParsed = null;
  if (isWorld && levelDatEntry) {
    const levelDatBytes = await levelDatEntry.async('uint8array');
    levelDatParsed = await parseLevelDat(levelDatBytes);
    if (levelDatParsed) worldName = levelDatParsed.oldName;
  }

  // 世界名纯文本副本（levelname.txt 与 level.dat 的 LevelName 一致，下载时随译名重写）
  let levelNameTxt = null;
  const levelNameTxtEntry = isWorld ? zip.file('levelname.txt') : null;
  if (levelNameTxtEntry) {
    try { levelNameTxt = (await levelNameTxtEntry.async('text')).trim(); } catch {}
  }
  
  // 提取 texts/ 文件夹下的语言文件
  const langFiles = [];
  for (const [path, entry] of Object.entries(zip.files)) {
    if (entry.dir || !/(^|\/)texts\//.test(path) || !/\.(lang|txt)$/i.test(path)) continue;
    const fileName = path.split('/').pop();
    const text = await entry.async('text');
    const entries = parseLangText(text);
    const language = inferLanguage(fileName);
    langFiles.push({ name: fileName, path, language, entries });
  }
  
  // 提取 manifest.json
  let manifest = null;
  const manifestEntry = zip.file('manifest.json');
  if (manifestEntry) {
    try {
      const text = await manifestEntry.async('text');
      const obj = JSON.parse(text);
      if (obj.header?.name || obj.header?.description) {
        manifest = { name: obj.header.name || '', description: obj.header.description || '' };
      }
    } catch {}
  }
  
  // 提取 NPC 对话
  const dialogue = await parseDialogues(zip);
  
  // 提取脚本字面量
  const scripts = [];
  for (const [path, entry] of Object.entries(zip.files)) {
    if (entry.dir || !/\.(js|ts)$/i.test(path)) continue;
    try {
      const code = await entry.async('text');
      const literals = extractScriptLiterals(code);
      if (literals.length) scripts.push({ path, literals });
    } catch {}
  }

  // 世界深层文本：只读提取（绝不写回），失败不影响整个世界文件的加载
  let worldTexts = null;
  if (isWorld) {
    try {
      const worldModule = await import('../world/worldtext.js');
      worldTexts = await worldModule.extractWorldTexts(zip);
    } catch (error) {
      worldTexts = { found: true, records: 0, tables: 0, logs: 0, signs: [], books: [], names: [], errors: [error.message] };
    }
  }

  const item = {
    kind: 'archive',
    name,
    extension: archiveExtOf(name),
    isWorld,
    worldName,
    levelDatParsed,
    levelNameTxt,
    langFiles,
    manifest,
    dialogue,
    scripts,
    worldTexts,
    rawBytes: bytes,
    translations: []  // 每语言一份独立译文快照，重复点击/新增语言时命中缓存不再请求翻译
  };
  // 世界默认源语言为「自动选择」，加载时先识别一次供界面显示（翻译时仍会按实际待译文本重新识别）
  if (isWorld) item.detectedSource = detectSourceLanguage(sourceSampleTexts(item));
  return item;
}
