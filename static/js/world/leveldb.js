// 只读 LevelDB 读取器（Minecraft 基岩版格式）。
//
// 链路：CURRENT → MANIFEST（VersionEdit）→ .ldb 排序表 → .log 写前日志回放。
// 基岩版用的是 Mojang fork：表块压缩类型多了 2 = Zlib、4 = ZlibRaw，
// 上游 LevelDB 只认 0 = None、1 = Snappy，所以通用 LevelDB 库读不了这些文件。
//
// 只读实现的两个取舍：
//   1. 不校验 CRC：读侧容错优先，坏一块就跳过该块，不整体失败；
//   2. 不做完整的版本合并：按文件编号升序应用（编号越大越新），对「取到最新文本」这个目的足够。

const BLOCK_SIZE = 32768;
const FOOTER_SIZE = 48;
const TABLE_MAGIC = [0x57, 0xfb, 0x80, 0x8b, 0x24, 0x75, 0x47, 0xdb];

// 二进制安全的字符串化（记录键可能含任意字节），只用作 Map 键
export function bytesToKey(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    out += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  }
  return out;
}

function readVarint(bytes, pos) {
  let value = 0;
  let shift = 0;
  let byte;
  do {
    if (pos >= bytes.length) throw new Error('varint 越界');
    byte = bytes[pos++];
    value += (byte & 0x7f) * Math.pow(2, shift);
    shift += 7;
  } while (byte & 0x80);
  return { value, pos };
}

function readSlice(bytes, pos) {
  const len = readVarint(bytes, pos);
  const start = len.pos;
  if (start + len.value > bytes.length) throw new Error('slice 越界');
  return { value: bytes.subarray(start, start + len.value), pos: start + len.value };
}

// 解压库按需加载：优先用页面已有的 pako，否则从 CDN 取 ESM 版本。
// 基岩版表块实际用 ZlibRaw，没有解压库就完全读不了。
let pakoPromise;
function getPako() {
  if (globalThis.pako) return Promise.resolve(globalThis.pako);
  if (pakoPromise === undefined) {
    pakoPromise = import('https://cdn.jsdmirror.com/npm/pako@2.1.0/dist/pako.esm.mjs')
      .then((mod) => globalThis.pako || mod.default || mod)
      .catch(() => null);
  }
  return pakoPromise;
}

function snappyDecompress(input) {
  let pos = 0;
  let length = 0;
  let shift = 0;
  let byte;
  do {
    byte = input[pos++];
    length += (byte & 0x7f) * Math.pow(2, shift);
    shift += 7;
  } while (byte & 0x80);
  const out = new Uint8Array(length);
  let o = 0;
  while (pos < input.length) {
    const tag = input[pos++];
    const type = tag & 3;
    if (type === 0) {
      let literal = tag >> 2;
      if (literal >= 60) {
        const extra = literal - 59;
        literal = 0;
        for (let i = 0; i < extra; i++) literal += input[pos++] * Math.pow(2, 8 * i);
      }
      literal += 1;
      out.set(input.subarray(pos, pos + literal), o);
      pos += literal;
      o += literal;
      continue;
    }
    let len;
    let offset;
    if (type === 1) {
      len = ((tag >> 2) & 7) + 4;
      offset = ((tag >> 5) << 8) | input[pos++];
    } else if (type === 2) {
      len = (tag >> 2) + 1;
      offset = input[pos] | (input[pos + 1] << 8);
      pos += 2;
    } else {
      len = (tag >> 2) + 1;
      offset = (input[pos] | (input[pos + 1] << 8) | (input[pos + 2] << 16) | (input[pos + 3] << 24)) >>> 0;
      pos += 4;
    }
    for (let i = 0; i < len; i++) {
      out[o] = out[o - offset];
      o++;
    }
  }
  return out;
}

async function decompressBlock(contents, type) {
  if (type === 0) return contents;
  if (type === 1) return snappyDecompress(contents);
  const pako = await getPako();
  if (!pako) throw new Error('缺少解压库，无法读取压缩的表块');
  if (type === 2) return pako.inflate(contents);
  if (type === 4) return pako.inflateRaw(contents);
  throw new Error('不支持的块压缩类型：' + type);
}

// BlockHandle 的 size 只含块内容，不含尾部 5 字节（1 字节压缩类型 + 4 字节 CRC）：
// 内容 = bytes[offset, offset+size)，类型字节在 offset+size
async function readBlock(bytes, offset, size) {
  const end = offset + size;
  if (end + 5 > bytes.length) throw new Error('表块越界');
  const type = bytes[end];
  return decompressBlock(bytes.subarray(offset, end), type);
}

function decodeBlockEntries(contents, onEntry) {
  if (contents.length < 4) return;
  const view = new DataView(contents.buffer, contents.byteOffset, contents.byteLength);
  const restarts = view.getUint32(contents.length - 4, true);
  const dataEnd = contents.length - 4 - restarts * 4;
  if (dataEnd < 0) return;
  let pos = 0;
  // 键复用同一块缓冲区：大表有几十万条记录，逐条 new Uint8Array 会产生大量垃圾
  let keyBuf = new Uint8Array(256);
  let keyLen = 0;
  while (pos < dataEnd) {
    const shared = readVarint(contents, pos); pos = shared.pos;
    const nonShared = readVarint(contents, pos); pos = nonShared.pos;
    const valueLen = readVarint(contents, pos); pos = valueLen.pos;
    const total = shared.value + nonShared.value;
    if (total > keyBuf.length) {
      const grown = new Uint8Array(Math.max(total, keyBuf.length * 2));
      grown.set(keyBuf.subarray(0, shared.value));
      keyBuf = grown;
    }
    keyBuf.set(contents.subarray(pos, pos + nonShared.value), shared.value);
    pos += nonShared.value;
    const value = contents.subarray(pos, pos + valueLen.value);
    pos += valueLen.value;
    keyLen = total;
    onEntry(keyBuf.subarray(0, keyLen), value);
  }
}

// BlockHandle = 两个连续 varint（offset、size），注意不是长度前缀切片
function readHandle(bytes, start = 0) {
  const offset = readVarint(bytes, start);
  const size = readVarint(bytes, offset.pos);
  return { offset: offset.value, size: size.value, pos: size.pos };
}

// 每读完若干块让出一次事件循环：大世界要读几千个块，一直占着主线程会让页面卡死无法点击/滚动
const yieldToUI = () => new Promise((resolve) => setTimeout(resolve, 0));
const YIELD_EVERY_BLOCKS = 128;

// 读一张 .ldb/.sst 表：footer → index 块 → 各数据块
// emit(用户键, 记录值) 由调用方决定怎么处理，流式使用时不必把每条记录都存下来
async function readTable(bytes, emit) {
  if (bytes.length < FOOTER_SIZE) throw new Error('表文件过小');
  for (let i = 0; i < 8; i++) {
    if (bytes[bytes.length - 8 + i] !== TABLE_MAGIC[i]) throw new Error('不是 LevelDB 表文件');
  }
  const footer = bytes.subarray(bytes.length - FOOTER_SIZE);
  // footer = metaindex handle + index handle + 填充 + 8 字节魔数
  const metaindexHandle = readHandle(footer, 0);
  const indexHandle = readHandle(footer, metaindexHandle.pos);
  const indexBlock = await readBlock(bytes, indexHandle.offset, indexHandle.size);

  const handles = [];
  decodeBlockEntries(indexBlock, (_key, value) => { handles.push(readHandle(value)); });
  let blocks = 0;
  for (const handle of handles) {
    const block = await readBlock(bytes, handle.offset, handle.size);
    decodeBlockEntries(block, (internalKey, value) => {
      // 内部键 = 用户键 + 8 字节 trailer（低字节是类型：1 写入 / 0 删除）
      if (internalKey.length <= 8) return;
      if (internalKey[internalKey.length - 8] !== 1) return;
      emit(internalKey.subarray(0, internalKey.length - 8), value);
    });
    if (++blocks % YIELD_EVERY_BLOCKS === 0) await yieldToUI();
  }
}

// 把 MANIFEST 的记录碎片拼成完整的 VersionEdit 载荷
function parseVersionRecords(bytes) {
  const records = [];
  let partial = new Uint8Array(0);
  for (let blockStart = 0; blockStart < bytes.length; blockStart += BLOCK_SIZE) {
    const blockEnd = Math.min(blockStart + BLOCK_SIZE, bytes.length);
    let pos = blockStart;
    while (pos + 7 <= blockEnd) {
      const len = bytes[pos + 4] | (bytes[pos + 5] << 8);
      const type = bytes[pos + 6];
      const start = pos + 7;
      const end = start + len;
      if (end > blockEnd) break;
      const payload = bytes.subarray(start, end);
      if (type === 1) records.push(payload);
      else if (type === 2) partial = payload;
      else if (type === 3) partial = concatBytes([partial, payload]);
      else if (type === 4) { records.push(concatBytes([partial, payload])); partial = new Uint8Array(0); }
      else break;
      pos = end;
    }
  }
  return records;
}

function concatBytes(list) {
  const total = list.reduce((sum, item) => sum + item.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const item of list) { out.set(item, pos); pos += item.length; }
  return out;
}

function decodeVersionEdit(payload) {
  const edit = { files: [], deleted: [], logNumber: 0, prevLogNumber: 0, nextFileNumber: 0, lastSequence: 0 };
  let pos = 0;
  while (pos < payload.length) {
    const tag = readVarint(payload, pos); pos = tag.pos;
    if (tag.value === 1) { pos = readSlice(payload, pos).pos; }             // comparator
    else if (tag.value === 2) { const v = readVarint(payload, pos); pos = v.pos; edit.logNumber = v.value; }
    else if (tag.value === 3) { const v = readVarint(payload, pos); pos = v.pos; edit.nextFileNumber = v.value; }
    else if (tag.value === 4) { const v = readVarint(payload, pos); pos = v.pos; edit.lastSequence = v.value; }
    else if (tag.value === 5) {                                              // compact pointer
      pos = readVarint(payload, pos).pos;
      pos = readSlice(payload, pos).pos;
    } else if (tag.value === 6) {                                            // deleted file
      pos = readVarint(payload, pos).pos;
      const file = readVarint(payload, pos); pos = file.pos;
      edit.deleted.push(file.value);
    } else if (tag.value === 7) {                                            // new file
      pos = readVarint(payload, pos).pos;
      const file = readVarint(payload, pos); pos = file.pos;
      pos = readVarint(payload, pos).pos;
      pos = readSlice(payload, pos).pos;
      pos = readSlice(payload, pos).pos;
      edit.files.push(file.value);
    } else if (tag.value === 9) {
      const v = readVarint(payload, pos); pos = v.pos; edit.prevLogNumber = v.value;
    } else {
      break;
    }
  }
  return edit;
}

function applyBatch(payload, emit) {
  if (payload.length < 12) return;
  let pos = 8; // 前 8 字节是起始序号，读取时用不到
  let count = payload[pos] | (payload[pos + 1] << 8) | (payload[pos + 2] << 16) | (payload[pos + 3] << 24);
  pos += 4;
  if (count < 0) return;
  // count 为 0 的写入器按「读到末尾为止」处理
  for (let i = 0; count === 0 ? pos < payload.length : i < count; i++) {
    if (pos >= payload.length) break;
    const type = payload[pos++];
    const keyLen = readVarint(payload, pos); pos = keyLen.pos;
    const key = payload.subarray(pos, pos + keyLen.value); pos += keyLen.value;
    if (type === 1) {
      const valueLen = readVarint(payload, pos); pos = valueLen.pos;
      const value = payload.subarray(pos, pos + valueLen.value); pos += valueLen.value;
      emit(key, value);
    } else if (type === 0) {
      emit(key, null); // 删除：流式模式下忽略即可，Map 模式会删掉对应项
    } else {
      break;
    }
  }
}

function replayLog(bytes, emit) {
  let partial = new Uint8Array(0);
  for (let blockStart = 0; blockStart < bytes.length; blockStart += BLOCK_SIZE) {
    const blockEnd = Math.min(blockStart + BLOCK_SIZE, bytes.length);
    let pos = blockStart;
    while (pos + 7 <= blockEnd) {
      const len = bytes[pos + 4] | (bytes[pos + 5] << 8);
      const type = bytes[pos + 6];
      const start = pos + 7;
      const end = start + len;
      if (end > blockEnd) break;
      const payload = bytes.subarray(start, end);
      if (type === 1) { applyBatch(payload, emit); partial = new Uint8Array(0); }
      else if (type === 2) partial = payload;
      else if (type === 3) partial = concatBytes([partial, payload]);
      else if (type === 4) { applyBatch(concatBytes([partial, payload]), emit); partial = new Uint8Array(0); }
      else break;
      pos = end;
    }
  }
}

const fileNumber = (name, ext) => {
  const match = name.toLowerCase().match(new RegExp('^0*(\\d+)\\.' + ext + '$'));
  return match ? Number(match[1]) : null;
};

// 解析 CURRENT + MANIFEST，拿到写回需要的关键元信息（活动日志编号、最新序号、存活文件）
export function readManifestInfo(files) {
  const info = { manifestName: null, logNumber: 0, prevLogNumber: 0, lastSequence: 0, nextFileNumber: 0, liveFiles: new Set(), error: null };
  if (files.has('CURRENT')) {
    try { info.manifestName = new TextDecoder().decode(files.get('CURRENT')).trim(); } catch {}
  }
  const manifest = info.manifestName ? files.get(info.manifestName) : null;
  if (!manifest) return info;
  try {
    for (const payload of parseVersionRecords(manifest)) {
      const edit = decodeVersionEdit(payload);
      if (edit.logNumber) info.logNumber = edit.logNumber;
      if (edit.prevLogNumber) info.prevLogNumber = edit.prevLogNumber;
      if (edit.lastSequence) info.lastSequence = edit.lastSequence;
      if (edit.nextFileNumber) info.nextFileNumber = edit.nextFileNumber;
      for (const file of edit.files) info.liveFiles.add(file);
      for (const file of edit.deleted) info.liveFiles.delete(file);
    }
  } catch (error) {
    info.error = error.message;
  }
  return info;
}

// files：Map<文件名（不含 db/ 前缀）, Uint8Array>
// options.onValue：流式回调（传了就只把每条记录的键值交给它，不建 Map、不做键的字符串化）
// 返回 { map, errors, records, tables, logs }
export async function readDatabase(files, options = {}) {
  const { onValue } = options;
  const names = [...files.keys()];
  const errors = [];
  const manifest = readManifestInfo(files);
  if (manifest.error) errors.push(manifest.manifestName + ': ' + manifest.error);
  const logNumber = manifest.logNumber;
  const liveFiles = manifest.liveFiles;

  // MANIFEST 缺失或解析失败时退回「读全部文件」，按编号升序应用（编号越大越新）
  const tables = names
    .map((name) => ({ name, number: fileNumber(name, 'ldb') ?? fileNumber(name, 'sst') }))
    .filter((item) => item.number !== null && (!liveFiles.size || liveFiles.has(item.number)))
    .sort((a, b) => a.number - b.number);
  const logs = names
    .map((name) => ({ name, number: fileNumber(name, 'log') }))
    .filter((item) => item.number !== null && (!manifest.manifestName || item.number >= logNumber))
    .sort((a, b) => a.number - b.number);

  const map = onValue ? null : new Map();
  let records = 0;
  const emit = onValue
    ? (key, value) => { if (value) { records++; onValue(value, key); } }
    : (key, value) => {
      if (value) { map.set(bytesToKey(key), value); records++; }
      else map.delete(bytesToKey(key));
    };

  for (const table of tables) {
    try { await readTable(files.get(table.name), emit); }
    catch (error) { errors.push(table.name + ': ' + error.message); }
  }
  for (const log of logs) {
    try { replayLog(files.get(log.name), emit); }
    catch (error) { errors.push(log.name + ': ' + error.message); }
  }

  return { map, errors, records, tables: tables.length, logs: logs.length };
}
