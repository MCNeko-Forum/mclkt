// 梗体中文署名提示：当前语言为 zh_meme 时在底栏显示翻译来源，切走时隐藏。
// 链接为 nofollow，全部由 JS 动态创建，不改 index.html。
import { currentLanguage, onLanguageChange } from './i18n/i18n.js';

const ID = 'memeCredit';

function createCredit() {
  const line = document.createElement('div');
  line.id = ID;
  line.className = 'footer-links';
  const anchor = document.createElement('a');
  anchor.href = 'https://meme.teahouse.team';
  anchor.target = '_blank';
  anchor.rel = 'nofollow noopener';
  anchor.textContent = '梗体中文翻译来自 https://meme.teahouse.team';
  line.appendChild(anchor);
  return line;
}

function getCredit() {
  let element = document.getElementById(ID);
  if (!element) {
    element = createCredit();
    const footer = document.querySelector('.site-footer');
    if (!footer) return null;
    footer.appendChild(element);
  }
  return element;
}

function update(code) {
  const element = getCredit();
  if (element) element.hidden = code !== 'zh_meme';
}

update(currentLanguage());
onLanguageChange(update);
