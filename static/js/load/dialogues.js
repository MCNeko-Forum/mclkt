// NPC 对话解析（minecraft:npc_dialogue）：遍历 dialogue/ 文件夹下的 JSON，提取 scenes 数组里的 npc_name / text / buttons[].name
export async function parseDialogues(zip) {
  const dialogues = [];
  for (const [path, entry] of Object.entries(zip.files)) {
    if (entry.dir || !(path.includes('/dialogue/') || path.startsWith('dialogue/')) || !path.endsWith('.json')) continue;
    try {
      const text = await entry.async('text');
      const obj = JSON.parse(text);
      const npcDlg = obj['minecraft:npc_dialogue'];
      if (!npcDlg?.scenes) continue;
      for (let sceneIndex = 0; sceneIndex < npcDlg.scenes.length; sceneIndex++) {
        const scene = npcDlg.scenes[sceneIndex];
        const npcName = typeof scene.npc_name === 'string' ? scene.npc_name : scene.npc_name?.rawtext?.[0]?.text;
        if (npcName) dialogues.push({ path, sceneIndex, field: 'npc_name', value: npcName });
        const sceneText = typeof scene.text === 'string' ? scene.text : scene.text?.rawtext?.[0]?.text;
        if (sceneText) dialogues.push({ path, sceneIndex, field: 'text', value: sceneText });
        if (scene.buttons) {
          scene.buttons.forEach((btn, i) => {
            if (btn.name) dialogues.push({ path, sceneIndex, field: `button_${i}`, value: btn.name });
          });
        }
      }
    } catch {}
  }
  return dialogues;
}

// 脚本字面量提取（启发式）：含字母 + 含空格 + 不含 % = 多词自然语句（非代码标识符）；含转义或 ${} 的跳过
// ponytail: 当前启发式跳过单词标识符和含 % 的格式串，可能漏掉部分翻译内容；升级方向是 AST 解析或正则库调用检测
export function extractScriptLiterals(code) {
  const literals = [];
  const re = /(["'`])(?:(?!\1|\\|\$\{).)*?\1/g;
  let match;
  while ((match = re.exec(code)) !== null) {
    const raw = match[0];
    const quote = raw[0];
    const content = raw.slice(1, -1);
    if (!content || content.includes('\\') || content.includes('${')) continue;
    if (/[a-zA-Z]/.test(content) && /\s/.test(content) && !content.includes('%')) {
      literals.push({ value: content, start: match.index, end: re.lastIndex });
    }
  }
  return literals;
}
