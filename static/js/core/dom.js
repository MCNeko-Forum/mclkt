// DOM 查询与通用小工具。
export const $ = (id) => document.getElementById(id);
export const snackbar = (message) => { $('snackbar').textContent = message; $('snackbar').open = true; };
export const escapeHtml = (value) => String(value).replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
