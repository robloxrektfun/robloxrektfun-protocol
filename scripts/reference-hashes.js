// Run once against the studied reference pages. Stores hashes only, never their words.
const fs = require('fs');
const path = require('path');
const { hash, htmlText, words, bigrams } = require('./copy');
const dir = process.argv[2];
let text = htmlText(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'));
for (const f of ['chaos.js']) {
  text += ' | ' + [...fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/(['"`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)]
    .map((m) => m[2]).filter((s) => /[A-Z]{2}|[a-z] [a-z]/.test(s) && !/[<>{}=/#]/.test(s)).join(' | ');
}
const segments = words(text);
const STOP = new Set('a an and are as at be but by for from has have he here how i if in into is it its no not one once like just only while before each still of off on or our out so than that the their them there they this to up us was we what when where which who why will with you your'.split(' '));
const out = {
  bigrams: [...new Set(bigrams(segments).map(hash))].sort(),
  words: [...new Set(segments.flat().filter((w) => w.length > 1 && !STOP.has(w)).map(hash))].sort(),
};
fs.writeFileSync(path.join(__dirname, '..', 'tests/reference-hashes.json'), JSON.stringify(out) + '\n');
console.log(out.bigrams.length, 'bigrams', out.words.length, 'words');
