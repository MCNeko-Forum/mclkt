# 世界深层内容（告示牌 / 书 / 命名牌）翻译方案评估

> 目标：评估能否让本工具翻译存放在世界 `db/` 目录（LevelDB）里的文本，以及有哪些可选方案、各自代价与推荐路线。
>
> 适用范围：`mcworld` / `mctemplate` 世界文件中的告示牌文本、书与成书内容、自定义名称（实体名与命名物品）。

---

## 一、结论摘要

**能改，但 can 改的关键不是 wasm，而是「能否安全读写 Mojang fork 版 LevelDB 文件格式 + 能否安全定位并回写 NBT 文本字段」。**

- wasm 只解决「性能」和「免移植已有实现」两件事，不解决格式正确性与存档安全。
- 目前**没有**可以直接 `npm i` 进浏览器、既能读又能写 mcworld 内 `db/` 的成品包：
  - 能读的（`mcbe-leveldb-reader`）不能写；
  - 能写的（`@jsprismarine/leveldb`、`@bds-test/leveldb`、`mcbe-leveldb`、`Bedrock-World-Editor`）全部依赖 Node 的 `fs` 或原生模块。
  - 通用 wasm LevelDB / `level` / `browser-level` 存的是自己的 OPFS / IndexedDB 格式，**不认** `db/*.ldb` 这种磁盘文件集，用不上。
- 因此推荐的不是「直接上 wasm」，而是分四步走：
  1. **先做只读提取 + 译文清单**（风险最低，当天可出原型）；
  2. **再做「追加式日志写入」**（不改 `.ldb`，只往 `.log` 追加一条批量写，实现量最小）；
  3. **完整读写作为后续能力**（移植纯 TS 实现或编译 wasm）；
  4. **同时提供「行为包 + Script API」旁路**（零存档风险，在游戏内生效）。

---

## 二、现状：为什么现在不能改

当前代码里这些开关是硬编码禁用的，理由写在文案里：「浏览器无法安全改写」。

| 位置 | 现状 |
| --- | --- |
| `index.html:123-125` | `data-scope="signs" / "books" / "customNames"` 三个 `mdui-switch` 带 `disabled` |
| `index.html:129` | `scopeNote` 文案说明 LevelDB 暂不支持，仅支持世界名 |
| `static/js/app.js:16` | `state.scope` 里 `signs/books/customNames` 默认 `true`，但 UI 禁用等于不可用 |
| `static/js/app.js:296` | `loadFile()` 只解析 `level.dat`、`levelname.txt`、`texts/`、`manifest.json`、NPC 对话、脚本，**完全没有读 `db/`** |
| `static/js/app.js:779` | 译文快照 `snap` 只有 `worldName / manifest / langFiles / dialogue / scripts` 五类 |
| `static/js/app.js:936` | `buildArchiveBlob()` 从原始字节重建 zip，不触碰 `db/` |
| `check.mjs:39` | 一条断言明确要求这三个开关**必须**是 `disabled`（改功能时这条要先改） |

也就是说：数据链路、UI、校验三处都缺，不是单点开关问题。

---

## 三、数据到底在哪：Bedrock LevelDB 结构要点

世界文件 `xxx.mcworld`（zip）内部：

```
world/
  level.dat
  levelname.txt
  db/
    CURRENT
    MANIFEST-0000xx
    0000xx.log        ← 写前日志（WAL），append-only
    0000xx.ldb        ← 排序表文件（SST）
    LOCK              ← 进程锁，可丢弃
    LOG / LOG.old     ← 人类可读日志，可丢弃
```

关键事实：

1. **Bedrock 用的不是标准 LevelDB**。Mojang 的 fork 增加了两种压缩类型：`2 = Zlib`、`4 = ZlibRaw`，其表块实际用 ZlibRaw 写入。上游 LevelDB 只认 `0 = None`、`1 = Snappy`，会直接拒绝 Bedrock 的 `.ldb` 文件。这是所有「通用 LevelDB 库」在此场景失效的根本原因。
2. **文本散落在两类记录里**：
   - **方块实体（BlockEntity）记录**：告示牌、讲台等。按区块坐标后缀存，键大致是「块实体 tag + 区块 X/Z + 维度」。
   - **实体（Entity）记录**：命名牌作用后的生物 `CustomName`、掉落物实体、容器内存放的物品名等。
   - 书与成书是**物品 NBT**，可能出现在玩家背包（`player_*` 键）、容器方块实体、或掉落物实体里。
   - 命名牌改名后的名字既可能在生物实体的 `CustomName`，也可能在物品的 `display.Name`，还可能被抄进告示牌/书的文本里——**同一个名字存在多份副本**。
3. **版本差异很大**：微软文档指出 1.18.20 起从 legacy actor storage 升级为 modern actor storage，键位置和 NBT 结构都变了。跨版本必须按存储版本分支处理，不能假设单一结构。
4. **NBT 必须字节级往返**：写错一个 TAG 类型、漏掉一个字段、压缩方式不符，世界直接打不开。项目里 `parseLevelDat / buildLevelDat`（`app.js:121/184`）用的「定位字节区间 → 计算 delta → 拼接」思路是正确范式，可以复用到 NBT 文本字段上。

> 结论：技术难点集中在「NBT 定位与安全回写」和「LevelDB 文件集重建」，wasm 只是实现手段之一。

---

## 四、方案总览

| 方案 | 能否真正改世界 | 实现体量 | 存档风险 | 浏览器可行性 | 备注 |
| --- | --- | --- | --- | --- | --- |
| **A. 只读提取 + 译文清单** | 否（只给清单/对照表） | 小（1-2 天） | 无 | 现成包可用 | 先验证需求与译文质量 |
| **B. 追加式日志写入（append-only `.log`）** | 是 | 中（3-6 天） | 中低 | 纯 JS 即可 | 不碰 `.ldb`，改动量最小 |
| **C. 完整读写 db/（移植纯 TS 实现）** | 是 | 大（1-2 周） | 中 | 需替换 `fs` | 通用性最好 |
| **D. 编译 wasm（Rust/C++ LevelDB）** | 是 | 大（2-4 周） | 中 | 需 MEMFS + zlib | 性能最好，体积 1-3 MB |
| **E. 行为包 + Script API 旁路** | 是（在游戏内生效） | 中（3-5 天） | **无**（游戏自己写盘） | 不涉及浏览器 | 需玩家装包并进游戏 |

---

## 五、方案 A：只读提取 + 译文清单（建议先做）

### 做法

1. 用 `mcbe-leveldb-reader`（Mojang 官方代码封装，浏览器可用，`readMcworld(blob)` 直接吃 Blob）读出所有键值。
2. 自写一个保守的 NBT 扫描器，只识别「字符串型 tag 且路径命中白名单」的字段，例如：
   - `BlockEntity` → 告示牌正反面文本（`FrontText` / `BackText` 的 `Text` 字段）
   - `Entity` → `CustomName` / `display.Name`
   - 物品 NBT → 书的 `title` / `author` / `pages[]`
3. 不做回写，只在 UI 里展示「原文 → 译文」对照表，并允许导出 `.lang` / `.csv` / `.txt` 清单。
4. 开关从 `disabled` 改为「可提取（暂不支持写回）」，文案说明清楚。

### 优点 / 缺点

- 优点：零风险、能立刻上线、能验证用户到底需不需要这个功能、能收集真实样本反推格式差异。
- 缺点：用户还要手动改；不满足「一键汉化」的期待。

> 建议：A 作为 B/C/E 的**前置采样阶段**，同时又是一个独立可发布的功能。

---

## 六、方案 B：追加式日志写入（性价比最高）

### 核心洞察

LevelDB 的写路径是 append-only：每次写入先追加到 `.log`（WAL），再进 memtable，之后才可能落成 `.ldb`。**因此可以在浏览器里完全跳过「写 SST / 重写 MANIFEST」，只做一件事：往当前最新的 `.log` 末尾追加一条批量写记录。**

为什么这比完整重建安全得多：

- 不产生新的 `.ldb` 文件，不需要 table builder、不需要块切分、不需要布隆过滤器；
- 只要**追加到同一个已有 `.log` 文件**，`MANIFEST` 的 `log_number` 不变，无需改 MANIFEST；
- 同一用户键写入更高 sequence 后就覆盖旧值，读取自然取到新值，语义正确；
- 万一写坏，损坏范围只在那条追加记录，且前面已有数据不受影响（配合备份即可回滚）。

### 需要实现的最小件

| 组件 | 说明 | 难度 |
| --- | --- | --- |
| CRC32C（Castagnoli） | 表驱动实现即可，LevelDB 的 block 尾与 log record 都用它 | 低（30 行） |
| Log record 格式 | `crc32c(4) + length(2) + type(1) + payload`，含 fragment 拼接规则 | 低-中 |
| WriteBatch 编码 | `seq(8) + count(4)` + 若干 `type(1) + varint32 keylen + key + [varint32 vallen + value]` | 低 |
| Internal key | 用户键 + 8 字节 `(seq << 8) | type`，`type=1` 为 value | 低 |
| ZlibRaw 解压 | 读取旧值需要；项目已有 `pako`（`app.js:124`）可复用 | 低 |
| NBT 文本定位与重建 | 复用 `buildLevelDat` 的 delta 拼接思路 | 中 |

**压缩这一环有现成解法**：`@jsprismarine/leveldb` 是 MIT/MPL-2.0 的**纯 TypeScript、零依赖**实现，已经处理了 ZlibRaw、CRC32C、table/log 格式与 manifest，是极好的参考实现（甚至可以直接裁剪出 log 写入部分复用，只把 `node:zlib` 换成 `pako`）。

### 风险点

- 追加后 `.log` 变大，游戏启动时会回放；Minecraft 自己会 compaction，可接受。
- 若 `.log` 编号与 MANIFEST 不一致（世界被异常关闭），需要先做一致性检查，检查不过就拒绝写入。
- 必须在 `LOCK` 存在时提示「请先在游戏里退出该世界」，并在导出时去掉 `LOCK`、`LOG`、`LOG.old`。

---

## 七、方案 C：完整读写（移植纯 TS 实现）

把 `@jsprismarine/leveldb` 的能力整体搬到浏览器：

1. 抽象出文件系统接口 `readFile / writeFile / listFiles`，浏览器侧用内存 Map 实现（数据来自 JSZip 解压后的 `db/`）；
2. 用 `pako` 替换 `node:zlib`（`deflateRawSync` → `pako.deflateRaw`，`inflateRawSync` → `pako.inflateRaw`）；
3. 保留其 table / manifest / snappy 实现；
4. 写入后重新打包整个 `db/` 回 zip。

- 优点：能力上限最高，未来可支持命令方块、计分板、结构等更多键。
- 缺点：工作量大；一旦做压缩/重建，出错面比方案 B 大；世界越大越吃内存。

**兼容性注意**：`CompressionStream` / `DecompressionStream` 在 Safari 14.1 上没有（Safari 16.4 才支持），所以**必须走 `pako`**，不能依赖原生流 API。

---

## 八、方案 D：编译成 wasm

### 可选路径

1. **Rust 路线**：用 `bedrock-rs` / `rusty-leveldb`（或 `leveldb-rs`）编译到 `wasm32-unknown-unknown` + `wasm-bindgen`，自己实现 VFS 层把文件读写映射到 JS 的 `Uint8Array`；压缩用 `flate2` 的纯 Rust 后端（避免 C 依赖）。
2. **C++ 路线**：把 Mojang fork 的 leveldb 编译到 `wasm32-wasi`，用 `-sUSE_ZLIB` 并补一个 MEMFS；或者干脆用 `wasi-sdk` + 自建内存文件系统。

### 评价

- 优点：性能最好（CRC32C、压缩、table 构建都在 wasm 里），且能**直接复用官方 fork 的代码**，格式正确性最稳。
- 缺点：产物体积 1-3 MB（对当前这个「纯前端、CDN 加载」的项目是不小的负担）；需要处理 wasm 内存与 JS 数据的零拷贝传递；调试成本高；Safari 14.1 对部分 wasm 特性保守，需锁 `-O2` 与 MVP 特性。
- **结论：wasm 适合做「方案 B/C 落地之后的性能优化」，不适合作为第一步。**

如果只想要「wasm 带来的确定性」，可以做混合：**NBT 解析 + 文本定位 + 日志追加用 JS（易调试），只把 CRC32C 与 ZlibRaw 压缩/解压做成 wasm**。这是性价比最高的 wasm 切入点。

---

## 九、方案 E：行为包 + Script API（零存档风险旁路）

这条路线**完全不碰 LevelDB**，而是给玩家一个一次性行为包，在游戏内用脚本改文本：

- 实体名：`entity.nameTag = "..."`（Script API 可写）；
- 物品名：`ItemStack.nameTag`；
- 告示牌：新版 `@minecraft/server` 提供了告示牌组件的读写能力（需按目标游戏版本确认可用性）；
- 书：需在物品 NBT 层面处理，视版本能力而定。

流程：工具导出「文本清单 JSON + 一个预置脚本的行为包」→ 玩家装包进世界运行一次 → 脚本按坐标/实体 ID 逐条改写。

- 优点：**存档风险为零**（写盘由游戏负责）、不受浏览器能力限制、跨平台（手机也能用）。
- 缺点：需要玩家装包并留在世界里跑一次；告示牌/书的脚本能力受版本限制；改完要卸载包。

> 这是很值得作为「方案 B/C 失败时的兜底」同时提供的功能，尤其对存档安全敏感的用户。

---

## 十、推荐路线

```
阶段 1（1-2 天）  方案 A：只读提取 + 对照表导出      → 立即上线，零风险
阶段 2（3-6 天）  方案 B：追加式日志写入              → 真正一键改，风险可控
阶段 3（可选）    方案 E：行为包旁路                  → 兜底 + 手机端
阶段 4（可选）    方案 C/D：完整读写或 wasm 加速      → 能力扩展/性能优化
```

理由：

1. 阶段 1 先把「翻译质量 + 格式差异」这两个不确定性消掉，避免在错误前提上做大投入；
2. 阶段 2 用最小实现拿到「能改」的结果，且保留了可回滚性；
3. 只有当真实世界样本足够多、用户明确需要更多内容类型时，才值得做 C/D。

---

## 十一、具体改动清单（若实施阶段 1 + 2）

### 依赖与脚本

- `index.html`：新增 `mcbe-leveldb-reader`（或自研 log 写入模块）的 ESM 引用，注意版本参数（`check.mjs:40` 要求 `app.js?v=N` 存在，改动后 bump）。
- 新增 `static/js/world/` 模块目录：
  - `nbt.js`：小端 NBT 读写（可参考 `app.js:121/184` 的既有实现风格）
  - `leveldb-log.js`：CRC32C、log record、WriteBatch、internal key
  - `world-text.js`：块实体/实体/物品 NBT 的文本定位与回写（白名单字段）

### 主流程

| 文件 | 改动 |
| --- | --- |
| `static/js/app.js:296` `loadFile()` | 世界文件额外解析 `db/`，产出 `item.db = { files: Map, extracted: [...] }`（只读） |
| `static/js/app.js:16` | `state.scope` 维持默认值，但 UI 解除禁用 |
| `static/js/app.js:779` `translateItem()` | `snap` 增加 `signs / books / customNames` 三类，走现有 `add(text)` 批量翻译 |
| `static/js/app.js:936` `buildArchiveBlob()` | 写入阶段：调 `leveldb-log` 追加批量写，替换 `db/` 下对应文件，剔除 `LOCK/LOG/LOG.old` |
| `index.html:123-125` | 去掉 `disabled`；新增「风险确认弹窗」（参考已有 `overwrite-dialog`） |
| `index.html:129` | 改写 `scopeNote`：说明支持范围与限制（如「仅改文本类 NBT 字段，不改结构」） |
| `check.mjs:39` | 断言从「必须 disabled」改为「必须可用」，并新增 round-trip 单测（构造小型 db fixture，写入后读回校验） |

### 多语言词典

`static/js/i18n/*.json` 12 个文件需同步新增/修改键（键集与占位符必须一致，`check.mjs` 会校验 86 键基线）：

- `scopeNote`、新增 `worldDbRisk`、`worldDbProgress`、`worldDbUnsupportedVersion`、`worldDbBackupHint` 等；
- `targets/*.json` 29 个译名词典无需改动。

---

## 十二、必须的安全护栏

1. **默认不写、显式确认**：写入前弹窗列出「将修改 N 条告示牌 / N 个实体名 / N 本书」，用户确认才继续。
2. **自动备份**：导出时把原始 `db/` 完整复制成 `db.backup-<时间戳>/`（或提示用户先手动备份）。
3. **格式一致性预检**：读 `CURRENT` → `MANIFEST` → `log_number`，不一致就拒绝写入。
4. **版本分支**：识别 1.18.20 前后 actor storage 差异；无法识别的版本直接拒绝，不做猜测。
5. **白名单字段**：只改已知路径的字符串 tag，其余字节原样保留（delta 拼接），并在导出前做 round-trip 校验（重新解析能读回全部原字段）。
6. **进度与体积上限**：`db/` 可能数百 MB，JSZip 全内存处理需要给出体积上限与进度提示。
7. **失败可回滚**：改写失败时丢弃内存结果，不产出半成品文件。

---

## 十三、验收标准

- 能读取真实 `mcworld`（1.14 ~ 当前版本至少各 1 个样本）并正确提取告示牌/书/实体名文本；
- 写入后，游戏能正常加载该世界，无「世界损坏」提示；
- 未修改的字段在重新读取时逐字节一致（round-trip）；
- 未开启对应开关时，`db/` 字节完全不变化；
- 12 种界面语言的文案与键集校验全部通过（`node check.mjs`）。

---

## 十四、待确认问题

1. 目标用户里，改「世界内文本」的需求占比是否足够高？（决定阶段 2 是否值得做）
2. 是否接受「必须先进游戏退出世界」的操作要求？
3. 现有翻译服务对告示牌这种短句、口语化文本的质量如何？
4. 是否需要支持命令方块与计分板（同样在 `db/` 里，但风险更高）？

---

## 参考资料

- [`mcbe-leveldb-reader`](https://www.npmjs.com/package/mcbe-leveldb-reader) —— Mojang 官方代码封装的只读实现，浏览器可用
- [`@jsprismarine/leveldb`](https://www.npmjs.com/package/@jsprismarine/leveldb) —— 纯 TypeScript、零依赖的 MCBE LevelDB 读写实现（ZlibRaw 支持）
- [`@bds-test/leveldb`](https://www.npmjs.com/package/@bds-test/leveldb) —— Node 侧世界读写与 NBT 往返参考
- [`mcbe-leveldb`](https://www.jsdelivr.com/package/npm/mcbe-leveldb) —— 世界数据工具集
- [`Bedrock-World-Editor`](https://github.com/8Crafter-Studios/Bedrock-World-Editor) —— 桌面端完整实现，可参考解析逻辑
- [`Mojang/minecraft-creator-tools`](https://github.com/Mojang/minecraft-creator-tools) —— 官方工具链与存储抽象
- [Actor Storage in Minecraft: Bedrock Edition](https://learn.microsoft.com/minecraft/creator/documents/actorstorage) —— 1.18.20 存储结构变更说明
- [`level`](https://www.npmjs.com/package/level) —— 说明浏览器侧 `browser-level` 使用 IndexedDB，不兼容磁盘文件集
