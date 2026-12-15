// LevelDB 写入的最小件：CRC32C、WriteBatch 编码、向 .log 追加一条记录。
// 之所以只追加日志、不重写 .ldb：LevelDB 的写路径本身就是 append-only，
// 追加一条带更高序号的批量写就会被正常回放，既不用写 SST 也不用改 MANIFEST。
//
// 写回前必须保证「日志文件 = MANIFEST 里的 log_number」，否则改动不会被回放。

const BLOCK_SIZE = 32768;
const HEADER_SIZE = 7; // crc32c(4) + length(2) + type(1)

// ---- CRC32C（Castagnoli）----
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0x82f63b78 ^ (c >>> 1)) : (c >>> 1);
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32c(bytes, crc = 0) {
  let c = (crc ^ 0xffffffff) >>> 0;
  for (let i = 0; i < bytes.length; i++) c = (CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)) >>> 0;
  return (c ^ 0xffffffff) >>> 0;
}

// LevelDB 对写入 log 的 CRC 做了右旋 15 位 + 加常数，读侧用 Unmask 还原
function maskCrc(crc) {
  return ((((crc >>> 15) | (crc << 17)) >>> 0) + 0xa282ead8) >>> 0;
}

function concatBytes(list) {
  const total = list.reduce((sum, item) => sum + item.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const item of list) { out.set(item, pos); pos += item.length; }
  return out;
}

function varint32(value) {
  const out = [];
  let rest = value >>> 0;
  while (rest >= 0x80) { out.push((rest & 0x7f) | 0x80); rest = rest >>> 7; }
  out.push(rest);
  return new Uint8Array(out);
}

function u32le(value) {
  return new Uint8Array([value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff]);
}

// WriteBatch：seq(u64) + count(u32) + 若干条「类型(1) + varint 键长 + 键 + varint 值长 + 值」
export function encodeWriteBatch(entries, sequence) {
  const header = new Uint8Array(12);
  header.set(u32le(sequence >>> 0), 0);
  header.set(u32le(Math.floor(sequence / 0x100000000)), 4);
  header.set(u32le(entries.length), 8);
  const parts = [header];
  for (const { key, value } of entries) {
    parts.push(new Uint8Array([1]), varint32(key.length), key, varint32(value.length), value);
  }
  return concatBytes(parts);
}

// 在日志文件末尾追加一条完整的 record（必要时分片，块尾不足 7 字节则补零对齐）
export function appendLogRecord(logBytes, payload) {
  const chunks = [];
  let blockOffset = logBytes.length % BLOCK_SIZE;
  let pos = 0;
  let begin = true;
  do {
    const leftover = BLOCK_SIZE - blockOffset;
    if (leftover < HEADER_SIZE) {
      if (leftover > 0) chunks.push(new Uint8Array(leftover)); // 补零到下一块
      blockOffset = 0;
    }
    const avail = BLOCK_SIZE - blockOffset - HEADER_SIZE;
    const take = Math.min(payload.length - pos, avail);
    const isLast = pos + take === payload.length;
    const type = begin && isLast ? 1 : begin ? 2 : isLast ? 4 : 3;
    const fragment = payload.subarray(pos, pos + take);
    const header = new Uint8Array(HEADER_SIZE);
    // CRC 覆盖「类型字节 + 数据」
    const crc = maskCrc(crc32c(fragment, crc32c(new Uint8Array([type]))));
    header.set(u32le(crc), 0);
    header.set([take & 0xff, (take >>> 8) & 0xff], 4);
    header[6] = type;
    chunks.push(header, fragment);
    blockOffset = (blockOffset + HEADER_SIZE + take) % BLOCK_SIZE;
    pos += take;
    begin = false;
  } while (pos < payload.length);
  if (logBytes.length === 0) return concatBytes(chunks);
  return concatBytes([logBytes, ...chunks]);
}

// 扫描日志里已有批次的最大序号（manifest 的 lastSequence 可能落后于日志）
export function maxLogSequence(logBytes) {
  let max = 0;
  let partial = new Uint8Array(0);
  const apply = (payload) => {
    if (payload.length < 12) return;
    let seq = 0;
    for (let i = 7; i >= 4; i--) seq = seq * 256 + payload[i];
    for (let i = 3; i >= 0; i--) seq = seq * 256 + payload[i];
    let count = payload[8] | (payload[9] << 8) | (payload[10] << 16) | (payload[11] << 24);
    if (count < 0) count = 0;
    if (count > 0) max = Math.max(max, seq + count - 1);
  };
  for (let blockStart = 0; blockStart < logBytes.length; blockStart += BLOCK_SIZE) {
    const blockEnd = Math.min(blockStart + BLOCK_SIZE, logBytes.length);
    let pos = blockStart;
    while (pos + HEADER_SIZE <= blockEnd) {
      const len = logBytes[pos + 4] | (logBytes[pos + 5] << 8);
      const type = logBytes[pos + 6];
      const start = pos + HEADER_SIZE;
      const end = start + len;
      if (end > blockEnd) break;
      const payload = logBytes.subarray(start, end);
      if (type === 1) { apply(payload); partial = new Uint8Array(0); }
      else if (type === 2) partial = payload;
      else if (type === 3) partial = concatBytes([partial, payload]);
      else if (type === 4) { apply(concatBytes([partial, payload])); partial = new Uint8Array(0); }
      else break;
      pos = end;
    }
  }
  return max;
}

export { concatBytes };
