// Counts every question the site serves, straight from the data files.
// Run it after adding or removing questions: node tools/gen-site-stats.mjs
// The banner reads assets/data/site-stats.json, so the number cannot go stale
// while this runs as part of publishing (see .github/workflows/site-stats.yml).
import { readFileSync, writeFileSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');

function arrayFrom(file) {
  const s = read(file);
  return JSON.parse(s.slice(s.indexOf('['), s.lastIndexOf(']') + 1));
}

const general = arrayFrom('assets/general-questions.js');
const generalCount = general.reduce((n, b) => n + (b.questions ? b.questions.length : 0), 0);
const parts = {
  general: generalCount,
  blocks: general.length,
  foundation: arrayFrom('assets/foundation-questions.js').length,
  tropical: arrayFrom('assets/tropical-questions.js').length,
  wagdy: arrayFrom('assets/tropical-end-wagdy-questions.js').length,
  end: arrayFrom('assets/tropical-end-bank-questions.js').length,
  cns: arrayFrom('assets/cns-questions.js').length,
  concept2: arrayFrom('assets/concept-2-questions.js').length,
};
const questions = Object.entries(parts)
  .filter(([k]) => k !== 'blocks')
  .reduce((n, [, v]) => n + v, 0);

const out = { questions, ...parts };
const target = new URL('assets/data/site-stats.json', ROOT);
let previous = null;
try { previous = JSON.parse(readFileSync(target, 'utf8')); } catch (e) { /* first run */ }
if (!previous || previous.questions !== questions) {
  writeFileSync(target, JSON.stringify(out, null, 1) + '\n');
  console.log('site-stats.json written:', questions);
} else {
  console.log('site-stats.json unchanged:', questions);
}
