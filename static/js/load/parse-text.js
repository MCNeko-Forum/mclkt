// 纯文本/文件名处理：语言文件解析与导出、扩展名与语言名归一化（无任何依赖）。
// 去掉误输的下载后缀，导出时统一由后缀选择器决定
export const stripExt = (value) => String(value).trim().replace(/\.(mcpack|mcaddon|mcworld|mctemplate|zip)$/i, '');
// 双后缀 + 副本标记：.mcpack / .mcaddon / .mcworld / .mctemplate 与结尾 .zip 之间的任意文本都视为副本标记整体去除
// （.mcpack.zip / .mcpack (1)(2)(3).zip / .mcpack - 副本.zip / .mcaddon（副本2）.zip 均保留最后的扩展名；中间文本不含点号，防止误吞正常文件名）
const DOUBLE_EXT_RE = /\.(mcpack|mcaddon|mcworld|mctemplate)[^.]*\.zip$/i;
// 导出后缀识别：双后缀识别为对应扩展名（去除结尾 .zip），其它后缀回退 zip
export function archiveExtOf(fileName) {
  const lower = fileName.toLowerCase();
  const m = lower.match(DOUBLE_EXT_RE);
  if (m) return m[1];
  const ext = lower.split('.').pop();
  return ['mcpack', 'mcaddon', 'mcworld', 'mctemplate', 'zip'].includes(ext) ? ext : 'zip';
}
// 包基础文件名：双后缀（含副本标记）整体去除（foo.mcpack (1).zip → foo），单后缀走 stripExt
export function packBaseName(fileName) {
  const name = String(fileName).trim();
  return DOUBLE_EXT_RE.test(name) ? name.replace(DOUBLE_EXT_RE, '') : stripExt(name);
}

export function inferLanguage(fileName) {
  const match = fileName.match(/^([A-Za-z]{2,3}_[A-Za-z]{2,4})\.(?:lang|txt)$/i);
  return match ? match[1] : '';
}

// 解析语言文件（.lang / .txt）：键值对格式，## 注释，空行忽略；stripCodes 选项移除颜色代码 §
export function parseLangText(text) {
  const lines = text.split(/\r?\n/);
  const entries = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('##')) {
      entries.push({ type: 'comment', content: line });
      continue;
    }
    const eqIndex = line.indexOf('=');
    if (eqIndex === -1) {
      entries.push({ type: 'invalid', content: line });
      continue;
    }
    const key = line.slice(0, eqIndex);
    const value = line.slice(eqIndex + 1);
    entries.push({ type: 'pair', key, value });
  }
  return entries;
}

export function exportLangText(entries) {
  return entries.map(e => {
    if (e.type === 'pair') return `${e.key}=${e.value}`;
    return e.content;
  }).join('\n');
}
