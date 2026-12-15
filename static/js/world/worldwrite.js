// 世界数据库文本的写回：把改好的文本以「追加 WriteBatch」的形式写进活动日志。
//
// 安全性设计：
//   - 只追加、不重写 .ldb：写坏了最多丢这一条追加记录，旧数据（.ldb + 原日志）一字未动
//   - 文本替换走字节级拼接：只改命中的字符串值（连同它的长度前缀），其余字节原样保留
//   - 写回前校验日志编号：只有能确定活动日志（MANIFEST 的 log_number）时才动手

import { readDatabase, readManifestInfo } from './leveldb.js';
import { encodeWriteBatch, appendLogRecord, maxLogSequence } from './leveldb-write.js';
import { scanPayload, createSink, scanRoots, parseCompoundWithSites } from './nbt.js';

// 与提取口径一致：去掉 § 格式码并去首尾空白
const normalize = (text) => String(text).replace(/§./g, '').trim();

function fileNumber(name, ext) {
  const match = name.toLowerCase().match(new RegExp('^0*(\\d+)\\.' + ext + '$'));
  return match ? Number(match[1]) : null;
}

// 找到可以安全追加的日志：编号最大的那个（LevelDB 回放时按编号升序，最后一个生效）
function findActiveLog(files, info) {
  if (!info.manifestName || !info.logNumber) return null;
  const logs = [...files.keys()]
    .map((name) => ({ name, number: fileNumber(name, 'log') }))
    .filter((item) => item.number !== null && item.number >= info.logNumber)
    .sort((a, b) => a.number - b.number);
  return logs.length ? logs[logs.length - 1] : null;
}

// TAG_String 的字节形式：u16 长度 + UTF-8
function encodeNbtString(text) {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > 0xffff) throw new Error('文本过长（超过 65535 字节）');
  const out = new Uint8Array(bytes.length + 2);
  out[0] = bytes.length & 0xff;
  out[1] = (bytes.length >> 8) & 0xff;
  out.set(bytes, 2);
  return out;
}

// 收集一条记录里所有 NBT 字符串值的字节区间（含去重，避免同一位置被替换两次）
function collectSites(recordBytes) {
  const sites = [];
  const seen = new Set();
  scanRoots(recordBytes, (_parsed, at) => {
    const withSites = parseCompoundWithSites(recordBytes, at);
    if (!withSites) return;
    for (const site of withSites.sites) {
      const mark = site.start + ':' + site.end;
      if (seen.has(mark)) continue;
      seen.add(mark);
      sites.push(site);
    }
  });
  return sites;
}

// 按替换清单重建一条记录：倒序拼接，避免偏移错位
function rebuildRecord(recordBytes, edits) {
  let out = recordBytes;
  for (const edit of [...edits].sort((a, b) => b.start - a.start)) {
    const next = new Uint8Array(out.length - (edit.end - edit.start) + edit.bytes.length);
    next.set(out.subarray(0, edit.start), 0);
    next.set(edit.bytes, edit.start);
    next.set(out.subarray(edit.end), edit.start + edit.bytes.length);
    out = next;
  }
  return out;
}

/**
 * 把数据库里命中的文本替换掉，返回新的文件表。
 * @param {Map<string, Uint8Array>} files db/ 下的文件（文件名 → 字节）
 * @param {Map<string, string>} replacements 旧文本（已归一化）→ 新文本
 * @returns {Promise<{ files: Map<string, Uint8Array>, changed: number, logFile: string|null, sequence: number }>}
 */
export async function rewriteWorldTexts(files, replacements) {
  if (!replacements || !replacements.size) return { files, changed: 0, logFile: null, sequence: 0 };

  const info = readManifestInfo(files);
  const activeLog = findActiveLog(files, info);
  if (!activeLog) throw new Error('无法确定活动日志文件（MANIFEST 缺失或日志编号对不上）');

  const writes = [];
  await readDatabase(files, {
    onValue: (value, key) => {
      // 先快速判断这条记录是否有命中文本（复用提取逻辑，口径一致）
      const sink = createSink();
      scanPayload(value, sink);
      const texts = sink.result.sign.concat(sink.result.book, sink.result.name);
      if (!texts.some((text) => replacements.has(text))) return;

      const edits = [];
      for (const site of collectSites(value)) {
        const next = replacements.get(normalize(site.value));
        if (next === undefined) continue;
        // 替换范围包含长度前缀（start 前 2 字节）与字符串数据
        edits.push({ start: site.start - 2, end: site.end, bytes: encodeNbtString(next) });
      }
      if (!edits.length) return;
      // 键是复用缓冲区里的视图，必须拷贝一份：否则所有写入共用同一块内存
      writes.push({ key: key.slice(), value: rebuildRecord(value, edits) });
    }
  });

  if (!writes.length) return { files, changed: 0, logFile: activeLog.name, sequence: 0 };

  const logBytes = files.get(activeLog.name);
  const sequence = Math.max(info.lastSequence, maxLogSequence(logBytes)) + 1;
  const batch = encodeWriteBatch(writes, sequence);
  const nextLog = appendLogRecord(logBytes, batch);

  const nextFiles = new Map(files);
  nextFiles.set(activeLog.name, nextLog);
  return { files: nextFiles, changed: writes.length, logFile: activeLog.name, sequence };
}
