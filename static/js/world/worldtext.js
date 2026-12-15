// 世界深层文本的只读提取入口：把一个世界压缩包里的 db/ 读成「告示牌 / 书 / 自定义名称」三组文本。
// 只读：不修改任何字节，也不回写压缩包。

import { readDatabase } from './leveldb.js';
import { scanPayload, createSink } from './nbt.js';

// Windows 下用资源管理器/Compress-Archive 重新打包的世界包，条目分隔符可能是反斜杠，两种都要认
const DB_ENTRY_RE = /(^|[\\/])db[\\/]([^\\/]+)$/i;

// 从 JSZip 实例里取出 db/ 下的所有文件（键为不含目录的文件名）
export async function readWorldDatabaseFiles(zip) {
  const files = new Map();
  for (const [path, entry] of Object.entries(zip.files)) {
    if (!entry || entry.dir) continue;
    const match = path.match(DB_ENTRY_RE);
    if (!match) continue;
    try { files.set(match[2], await entry.async('uint8array')); } catch {}
  }
  return files;
}

// 某个 db 文件在压缩包里的原始路径（写回时沿用原路径，兼容子目录与反斜杠条目）
export function dbEntryPath(zip, name) {
  for (const path of Object.keys(zip.files)) {
    const match = path.match(DB_ENTRY_RE);
    if (match && match[2] === name) return path;
  }
  return null;
}

// files：Map<文件名, Uint8Array>；返回分类后的文本与读取过程中的错误
// 流式读取：逐条记录交给扫描器，不在内存里建 85 万条记录的 Map（大世界能省下大量时间与内存）
export async function collectWorldTexts(files) {
  const sink = createSink();
  const { errors, records, tables, logs } = await readDatabase(files, {
    onValue: (value) => scanPayload(value, sink)
  });
  return {
    found: true,
    records,
    tables,
    logs,
    signs: sink.result.sign,
    books: sink.result.book,
    names: sink.result.name,
    errors
  };
}

export async function extractWorldTexts(zip) {
  const files = await readWorldDatabaseFiles(zip);
  if (!files.size) return { found: false, records: 0, tables: 0, logs: 0, signs: [], books: [], names: [], errors: [] };
  try {
    return await runInWorker(files);
  } catch {
    // Worker 不可用（模块 Worker 不被支持 / 加载失败 / 超时）：退回主线程，功能不受影响
    return collectWorldTexts(files);
  }
}

// ---- Worker 调度 ----
// 大世界有几十万条记录，放 Worker 里解析，主线程只负责传输字节，界面不卡。
// 模块 Worker 需要 Chrome 80+ / Firefox 114+ / Safari 15+；更老的浏览器由 runInWorker 抛错后回落主线程。
let worker = null;
let workerSeq = 0;
const workerPending = new Map();

function rejectPending(reason) {
  for (const pending of workerPending.values()) pending.reject(new Error(reason));
  workerPending.clear();
}

function getWorker() {
  if (worker) return worker;
  if (typeof Worker === 'undefined') return null;
  try {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  } catch {
    worker = null;
    return null;
  }
  worker.onmessage = (event) => {
    const { id, ok, result, error } = event.data || {};
    const pending = workerPending.get(id);
    if (!pending) return;
    workerPending.delete(id);
    if (ok) pending.resolve(result);
    else pending.reject(new Error(error || 'worker failed'));
  };
  worker.onerror = () => {
    rejectPending('worker error');
    try { worker.terminate(); } catch {}
    worker = null;
  };
  return worker;
}

function runInWorker(files) {
  const instance = getWorker();
  if (!instance) return Promise.reject(new Error('worker unavailable'));
  const id = ++workerSeq;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      workerPending.delete(id);
      reject(new Error('worker timeout'));
    }, 120000);
    workerPending.set(id, {
      resolve: (value) => { clearTimeout(timer); resolve(value); },
      reject: (error) => { clearTimeout(timer); reject(error); }
    });
    instance.postMessage({ id, files });
  });
}
