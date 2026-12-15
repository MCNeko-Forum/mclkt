// 小端 NBT 只读解析与文本字段提取（基岩版存档使用小端 NBT）。
// 只做两件事：解析出 compound 结构、把已知字段里的字符串分类收集；
// 不做任何写回，也不构建完整的类型信息（类型只在解析时用到）。
//
// 设计要点：世界数据库里的记录布局随版本变化（旧版独立的 BlockEntity/Entity 记录、
// 新版把方块实体塞进区块载荷），因此不依赖具体键标签，而是扫描载荷里 NBT 根 compound
// 的固定签名 0A 00 00，命中后按字段名白名单提取，版本无关。

const td = new TextDecoder();
const MAX_DEPTH = 40;

// 告示牌旧格式没有 FrontText/BackText，只能靠这些同层字段确认「这确实是一块告示牌」
const SIGN_MARKERS = ['IsWaxed', 'IgnoreLegacyBugResolved', 'SignTextIgnoreLegacyBugResolved', 'OwnerXUID', 'HideGlowOutline', 'PersistFormatting'];

const fail = (reason) => { throw new Error(reason); };

function u16(b, p) {
  if (p + 2 > b.length) fail('u16 越界');
  return b[p] | (b[p + 1] << 8);
}

function i32(b, p) {
  if (p + 4 > b.length) fail('i32 越界');
  return b[p] | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24);
}

function u64(b, p) {
  if (p + 8 > b.length) fail('u64 越界');
  let value = 0;
  for (let i = 7; i >= 0; i--) value = value * 256 + b[p + i];
  return value;
}

// sites：可选的「字符串位置」收集器，写回时用来做字节级替换
function readString(b, p, sites) {
  const len = u16(b, p);
  const start = p + 2;
  if (start + len > b.length) fail('字符串越界');
  const value = td.decode(b.subarray(start, start + len));
  if (sites) sites.push({ start, end: start + len, value });
  return { value, pos: start + len };
}

// 按 tag 类型读取一个负载，返回 { value, pos }
function payload(type, b, p, depth, sites) {
  if (depth > MAX_DEPTH) fail('NBT 嵌套过深');
  switch (type) {
    case 1: if (p + 1 > b.length) fail('TAG_Byte 越界'); return { value: b[p], pos: p + 1 };
    case 2: return { value: (u16(b, p) << 16) >> 16, pos: p + 2 };
    case 3: return { value: i32(b, p), pos: p + 4 };
    case 4: return { value: u64(b, p), pos: p + 8 };
    case 5: {
      if (p + 4 > b.length) fail('TAG_Float 越界');
      return { value: new DataView(b.buffer, b.byteOffset + p, 4).getFloat32(0, true), pos: p + 4 };
    }
    case 6: {
      if (p + 8 > b.length) fail('TAG_Double 越界');
      return { value: new DataView(b.buffer, b.byteOffset + p, 8).getFloat64(0, true), pos: p + 8 };
    }
    case 7: { // TAG_Byte_Array
      const len = i32(b, p);
      if (len < 0 || p + 4 + len > b.length) fail('TAG_Byte_Array 越界');
      return { value: b.subarray(p + 4, p + 4 + len), pos: p + 4 + len };
    }
    case 8: return readString(b, p, sites);
    case 9: { // TAG_List
      const elem = b[p];
      const count = i32(b, p + 1);
      if (count < 0) fail('列表长度为负');
      let pos = p + 5;
      const list = [];
      if (elem === 0) return { value: list, pos };
      for (let i = 0; i < count; i++) {
        const item = payload(elem, b, pos, depth + 1, sites);
        list.push(item.value);
        pos = item.pos;
      }
      return { value: list, pos };
    }
    case 10: return readCompound(b, p, depth + 1, sites);
    case 11: { // TAG_Int_Array
      const count = i32(b, p);
      if (count < 0 || p + 4 + count * 4 > b.length) fail('TAG_Int_Array 越界');
      const out = [];
      for (let i = 0; i < count; i++) out.push(i32(b, p + 4 + i * 4));
      return { value: out, pos: p + 4 + count * 4 };
    }
    case 12: { // TAG_Long_Array（只需要跳过）
      const count = i32(b, p);
      if (count < 0 || p + 4 + count * 8 > b.length) fail('TAG_Long_Array 越界');
      return { value: null, pos: p + 4 + count * 8 };
    }
    default: return fail('未知 NBT tag 类型：' + type);
  }
}

function readCompound(b, p, depth, sites) {
  if (depth > MAX_DEPTH) fail('NBT 嵌套过深');
  const out = {};
  let pos = p;
  for (;;) {
    if (pos >= b.length) fail('compound 未闭合');
    const type = b[pos++];
    if (type === 0) return { value: out, pos };
    // 字段名不收集：写回替换只针对值，不能动键名
    const name = readString(b, pos);
    pos = name.pos;
    const value = payload(type, b, pos, depth + 1, sites);
    pos = value.pos;
    out[name.value] = value.value;
  }
}

// 从 offset 处尝试解析一个根 compound（签名 0x0A 0x00 0x00），失败返回 null
export function parseCompoundAt(bytes, offset) {
  if (offset + 3 > bytes.length) return null;
  if (bytes[offset] !== 10 || bytes[offset + 1] !== 0 || bytes[offset + 2] !== 0) return null;
  try {
    const body = readCompound(bytes, offset + 3, 0);
    return { value: body.value, end: body.pos };
  } catch {
    return null;
  }
}

// 解析根 compound 并记录其中每个字符串值的字节区间（写回替换用）
export function parseCompoundWithSites(bytes, offset) {
  if (offset + 3 > bytes.length) return null;
  if (bytes[offset] !== 10 || bytes[offset + 1] !== 0 || bytes[offset + 2] !== 0) return null;
  const sites = [];
  try {
    const body = readCompound(bytes, offset + 3, 0, sites);
    return { value: body.value, end: body.pos, sites };
  } catch {
    return null;
  }
}

// 收集器：去重、去掉 § 格式码、丢弃空串与超长串
export function createSink() {
  const result = { sign: [], book: [], name: [] };
  const seen = { sign: new Set(), book: new Set(), name: new Set() };
  return {
    result,
    add(category, text) {
      const value = String(text).replace(/§./g, '').trim();
      if (!value || value.length > 2000 || seen[category].has(value)) return;
      seen[category].add(value);
      result[category].push(value);
    }
  };
}

function addIfText(node, sink, category) {
  if (node && typeof node === 'object' && typeof node.Text === 'string') sink.add(category, node.Text);
}

// 按字段名白名单提取文本；只认已知结构，避免把 ID、坐标等当作文本
function walk(node, sink) {
  if (!node || typeof node !== 'object') return;
  if (node instanceof Uint8Array) return;
  if (Array.isArray(node)) {
    for (const item of node) walk(item, sink);
    return;
  }

  // 告示牌（新格式：FrontText / BackText 各是一个带 Text 的 compound）
  addIfText(node.FrontText, sink, 'sign');
  addIfText(node.BackText, sink, 'sign');
  // 告示牌（旧格式：同层 Text + 告示牌标记字段）
  if (typeof node.Text === 'string' && SIGN_MARKERS.some((key) => key in node)) sink.add('sign', node.Text);

  // 自定义名称：实体 CustomName、物品 display.Name
  if (typeof node.CustomName === 'string') sink.add('name', node.CustomName);
  const display = node.display || node.Display;
  if (display && typeof display === 'object' && typeof display.Name === 'string') sink.add('name', display.Name);

  // 书与成书：pages 有两种存法——字符串列表，或 {photoname, text} 复合标签列表（基岩版成书用后者）
  if (Array.isArray(node.pages)) {
    let hasPage = false;
    for (const page of node.pages) {
      const pageText = typeof page === 'string' ? page : (page && typeof page.text === 'string' ? page.text : '');
      if (!pageText) continue;
      hasPage = true;
      sink.add('book', pageText);
    }
    if (hasPage) {
      if (typeof node.title === 'string') sink.add('book', node.title);
      if (typeof node.author === 'string') sink.add('book', node.author);
    }
  } else if (typeof node.title === 'string' && typeof node.author === 'string') {
    sink.add('book', node.title);
  }

  for (const key of Object.keys(node)) {
    const value = node[key];
    if (value && typeof value === 'object') walk(value, sink);
  }
}

// 扫描任意二进制载荷里的 NBT 根 compound 签名（0x0A 0x00 0x00），逐个解析后交给回调
// 用原生 indexOf 跳到下一个 0x0A 候选位置（比逐字节 JS 循环快数倍），再校验后两字节
// budget 限制单条记录的最大解析尝试次数，防止畸形数据拖慢页面
export function scanRoots(bytes, onRoot, budget = 4000) {
  let attempts = 0;
  let from = 0;
  while (from + 3 <= bytes.length) {
    const at = bytes.indexOf(10, from);
    if (at < 0) return;
    if (at + 3 > bytes.length) return;
    if (bytes[at + 1] !== 0 || bytes[at + 2] !== 0) { from = at + 1; continue; }
    if (++attempts > budget) return;
    const parsed = parseCompoundAt(bytes, at);
    if (parsed && parsed.end > at + 3) onRoot(parsed, at);
    from = at + 1;
  }
}

// 在任意二进制载荷里扫描 NBT 根 compound 签名并提取文本
export function scanPayload(bytes, sink, budget = 4000) {
  scanRoots(bytes, (parsed) => walk(parsed.value, sink), budget);
}
