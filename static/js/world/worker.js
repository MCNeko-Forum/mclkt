// 世界数据库只读提取的 Worker 入口（ES 模块 Worker）。
// 主线程把 db/ 下的文件字节传进来，这里解析 LevelDB 并提取文本，避免大世界读取时阻塞界面。
// 兼容性：模块 Worker 需要 Chrome 80+ / Firefox 114+ / Safari 15+；
// 更老的浏览器（Firefox 79、Safari 14.1）由调用方回落到主线程执行。

import { collectWorldTexts } from './worldtext.js';

self.onmessage = async (event) => {
  const { id, files } = event.data || {};
  try {
    const result = await collectWorldTexts(files);
    self.postMessage({ id, ok: true, result });
  } catch (error) {
    self.postMessage({ id, ok: false, error: String((error && error.message) || error) });
  }
};
