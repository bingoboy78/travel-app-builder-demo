// Text from a trip is never trusted as HTML: html`` escapes every value except nested html``.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ESC[ch]);

class Html {
  constructor(text) { this.text = text; }
  toString() { return this.text; }
}
const put = (v) => {
  if (v === null || v === undefined || v === false || v === true) return '';
  if (v instanceof Html) return v.text;
  if (Array.isArray(v)) return v.map(put).join('');
  return esc(v);
};
export const html = (strings, ...values) => new Html(strings.reduce((out, s, i) => out + put(values[i - 1]) + s));

// Links that come from data may only be web pages
export const webUrl = (url) => (/^https?:\/\//i.test(url || '') ? url : null);
