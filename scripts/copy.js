// Visible-copy extraction for the originality gate.
const crypto = require('crypto');
const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);
const entity = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&\w+;/g, ' ');
function htmlText(html) {
  const body = html.replace(/<!doctype[^>]*>/i, ' ').replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, ' | ').replace(/<!--[\s\S]*?-->/g, ' ');
  const attrs = [...html.matchAll(/(?:aria-label|title|alt|content="Robloxrekt:|name="description" content)="([^"]*)"/g)].map((m) => m[1] || '');
  const text = body.replace(/<\/?(p|h\d|li|a|button|span|div|section|nav|header|title|article|figure|table|caption|td|th|tr)\b[^>]*>/gi, ' | ').replace(/<\/?[a-z][^>]*>/gi, ' ');
  return entity([text, ...attrs].join(' | '));
}
// Segments never join across element boundaries.
function words(text) {
  return text.split(/[|.!?:;,\n·]+/).map((seg) => seg.toLowerCase().replace(/[’']/g, '').match(/[a-z]+/g) || []).filter((s) => s.length);
}
const bigrams = (segments) => segments.flatMap((s) => s.slice(1).map((w, i) => s[i] + ' ' + w));
// User-facing string literals in a script: class names and selectors are removed first.
function jsText(code) {
  const clean = code.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n')
    .replace(/(className\s*=|querySelector(All)?\(|closest\??\.?\(|matches\(|\$\$?\()\s*'[^']*'/g, '$1')
    .replace(/\bel\('[a-z]+', '[^']*'/g, 'el(');
  return [...clean.matchAll(/(['"])((?:(?!\1)[^\\\n]|\\.)*)\1/g)].map((m) => m[2])
    .filter((s) => /[A-Z]{3}|^\W*[A-Z]?[a-z]+( [A-Za-z]+)+/.test(s) && !/[<>{}=/#()\[\]]|^\.|^--|https?:/.test(s));
}
module.exports = { hash, htmlText, jsText, words, bigrams };
