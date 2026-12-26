// 资源包语言键翻译器入口：只负责引用各功能模块，具体实现按功能分目录存放。
// 目录约定：
//   app/       启动流程与页面事件绑定
//   core/      DOM 查询、共享状态、常量与主题
//   export/    结果命名、下载与压缩包重建
//   i18n/      界面词典与翻译
//   lang/      基岩语言码、语言名与源语言推断
//   load/      文件解析（.lang / 压缩包 / level.dat / NPC 对话 / 脚本字面量）
//   translate/ 术语匹配与批量翻译
//   ui/        工作区、语言下拉与术语表界面
//   world/     世界数据库（LevelDB）读写

import './core/theme.js';
import './core/dom.js';
import './core/constants.js';
import './core/state.js';
import './lang/helpers.js';
import './load/parse-text.js';
import './load/leveldat.js';
import './load/dialogues.js';
import './load/file.js';
import './translate/glossary.js';
import './export/download.js';
import './translate/engine.js';
import './ui/workspace.js';
import './ui/selects.js';
import './ui/glossary.js';
import './meme-credit.js';
import './app/bootstrap.js';
