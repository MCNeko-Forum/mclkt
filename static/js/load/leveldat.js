// TextEncoder / TextDecoder 全局实例复用
const te = new TextEncoder();
const td = new TextDecoder();

// level.dat 解析（Bedrock Edition 格式）：头部 int32 存储版本（固定10）+ int32 NBT大小，后跟小端序未压缩 NBT
// 字符串长度 u16（上限0xffff），列表计数 i32；原生未压缩，兼容 gzip/zlib 压缩（嗅探魔数）
export async function parseLevelDat(rawBytes) {
  let bytes = new Uint8Array(rawBytes);  // 强制转换，避免 Node.js Buffer 兼容问题
  let compression = null;
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) { bytes = new Uint8Array(pako.ungzip(bytes)); compression = 'gzip'; }
  else if (bytes[0] === 0x78 && (bytes[1] === 0x9c || bytes[1] === 0xda)) { bytes = new Uint8Array(pako.inflate(bytes)); compression = 'deflate'; }
  
  // 辅助函数：读取小端整数（避免 Node.js buffer 问题）
  const getInt32LE = (offset) => bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24);
  const getUint16LE = (offset) => bytes[offset] | (bytes[offset + 1] << 8);
  
  const storageVersion = getInt32LE(0);
  const nbtSize = getInt32LE(4);
  
  function findLevelNameTag() {
    let pos = 8;
    const tags = [];
    while (pos < bytes.length) {
      const tagType = bytes[pos++];
      if (tagType === 0) break;
      const nameLen = getUint16LE(pos); pos += 2;
      const name = td.decode(bytes.slice(pos, pos + nameLen)); pos += nameLen;
      tags.push({ tagType, name });
      
      // TAG_Compound (10): 跳过名字后继续扫描内部 tags（不跳过 value）
      if (tagType === 10) continue;
      
      if (tagType === 8 && name === 'LevelName') {
        const valueLen = getUint16LE(pos);
        const valueStart = pos + 2;
        const valueEnd = valueStart + valueLen;
        return { valueStart, valueEnd, valueLen, oldName: td.decode(bytes.slice(valueStart, valueEnd)) };
      }
      if (tagType === 1) pos += 1;
      else if (tagType === 2) pos += 2;
      else if (tagType === 3) pos += 4;
      else if (tagType === 4) pos += 8;
      else if (tagType === 5) pos += 4;
      else if (tagType === 6) pos += 8;
      else if (tagType === 7) { const len = getInt32LE(pos); pos += 4 + len; }
      else if (tagType === 8) { const len = getUint16LE(pos); pos += 2 + len; }
      else if (tagType === 9) { 
        const listType = bytes[pos++]; 
        const count = getInt32LE(pos); 
        pos += 4;
        // 跳过 list 内容（简化：假设空列表或基本类型列表）
        if (listType === 1) pos += count;
        else if (listType === 2) pos += count * 2;
        else if (listType === 3) pos += count * 4;
        else if (listType === 4) pos += count * 8;
        else if (listType === 5) pos += count * 4;
        else if (listType === 6) pos += count * 8;
      }
      else { console.warn('未知 NBT tag 类型:', tagType, 'at', pos - nameLen - 3); return null; }
    }
    console.warn('未找到 LevelName，已扫描 tags:', tags);
    return null;
  }
  
  const tag = findLevelNameTag();
  if (!tag) return null;
  return { bytes, storageVersion, nbtSizeOffset: 4, compression, ...tag };
}

export async function buildLevelDat(parsed, newName) {
  const newNameBytes = te.encode(newName);
  if (newNameBytes.length > 0xffff) throw new Error('世界名称过长（超 65535 字节）');
  
  const newNameBytesLength = newNameBytes.length;
  const oldLen = parsed.valueEnd - parsed.valueStart;
  const delta = newNameBytesLength - oldLen;
  
  const result = new Uint8Array(parsed.bytes.length + delta);
  result.set(parsed.bytes.slice(0, parsed.valueStart - 2));
  
  // 写入新名称长度（u16 小端）
  result[parsed.valueStart - 2] = newNameBytesLength & 0xff;
  result[parsed.valueStart - 1] = (newNameBytesLength >> 8) & 0xff;
  
  result.set(newNameBytes, parsed.valueStart);
  result.set(parsed.bytes.slice(parsed.valueEnd), parsed.valueStart + newNameBytesLength);
  
  // 写入新 NBT 大小（i32 小端）
  const newNbtSize = parsed.bytes.length - 8 + delta;
  result[parsed.nbtSizeOffset] = newNbtSize & 0xff;
  result[parsed.nbtSizeOffset + 1] = (newNbtSize >> 8) & 0xff;
  result[parsed.nbtSizeOffset + 2] = (newNbtSize >> 16) & 0xff;
  result[parsed.nbtSizeOffset + 3] = (newNbtSize >> 24) & 0xff;
  
  // 如果原始输入是压缩的，重新压缩
  if (parsed.compression === 'gzip') {
    const stream = new CompressionStream('gzip');
    return await streamBytes(result, stream);
  } else if (parsed.compression === 'deflate') {
    const stream = new CompressionStream('deflate');
    return await streamBytes(result, stream);
  }
  
  return result;
}
