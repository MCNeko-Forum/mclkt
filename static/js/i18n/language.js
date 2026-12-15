import { t, currentLanguage, setupPageLanguage } from './i18n.js';

// 语言初始化直接复用 i18n.js：Cookie / ?lang= / 浏览器语言优先级、静态文案绑定、
// 菜单选中态、标题与描述都由它处理，这里只负责语言菜单点击。
const page = setupPageLanguage({ titleKey: 'appTitle', descriptionKey: 'appDescription' });
export const languageReady = page.ready;
export const changeLanguage = page.change;

const snackbar = document.getElementById('snackbar');
const notify = (message) => {
  if (!snackbar) return;
  snackbar.textContent = message;
  snackbar.open = true;
};

// MDUI 2 的单选菜单在选中项变化时派发 change，比监听每个菜单项的 click 更可靠：
// 菜单项内部焦点元素会拦截 click，宿主上的点击监听收不到。
const menu = document.querySelector('.language-menu');
menu?.addEventListener('change', async () => {
  const code = menu.value;
  if (!code || code === currentLanguage()) return;
  try {
    // 面板返回 false 表示切换被更新的一次请求取代，此时以当前语言为准回写菜单。
    if (!(await changeLanguage(code))) menu.value = currentLanguage();
  }
  catch (error) {
    // 加载失败时把菜单选中态改回当前语言，避免界面与菜单不一致。
    menu.value = currentLanguage();
    notify(t('languageFailed', { reason: error.message }));
  }
});
