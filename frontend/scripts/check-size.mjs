#!/usr/bin/env node
/**
 * Poids de l'application face au budget (R35). À lancer après `npm run build` :
 *   npm run size
 * Mesure en gzip (ce qui transite réellement) :
 *   - le chargement initial : script d'entrée, modules préchargés et CSS référencés par index.html ;
 *   - chaque morceau chargé à la demande (éditeur, calendrier, graphiques, pages).
 * Code de sortie 1 si un budget est dépassé : utilisable tel quel en intégration continue (F22).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

/**
 * Budgets en Ko gzip, fixés à l'étape F21 (le plan prévoyait F0). Les dépasser demande une
 * décision, pas une hausse silencieuse.
 * - initialJs / initialCss : ce que télécharge toute première visite (page de connexion comprise).
 * - chunk : toute page ou fenêtre chargée à la demande.
 * - heavy : les bibliothèques lourdes isolées volontairement (R35), avec leur propre plafond.
 */
const BUDGET = {
  initialJs: 350,
  initialCss: 30,
  chunk: 100,
  heavy: { 'article-editor': 350, 'task-calendar': 120 },
};
/** Données d'emojis de l'éditeur, une par langue : seule celle de la langue active est téléchargée. */
const EMOJI_LOCALE = /^assets\/[a-z]{2}(-[A-Za-z]{2,4})?-[\w-]{8}-[\w-]{8}\.js$/;

const dist = join(import.meta.dirname, '..', 'dist');
const kb = (bytes) => bytes / 1024;
const fmt = (bytes) => `${kb(bytes).toFixed(1).padStart(7)} Ko`;

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

let html;
try {
  html = readFileSync(join(dist, 'index.html'), 'utf8');
} catch {
  console.error('dist/index.html introuvable : lancez `npm run build` avant `npm run size`.');
  process.exit(2);
}

const gz = (path) => gzipSync(readFileSync(path), { level: 9 }).length;
const referenced = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+)"/g)].map((m) => m[1]);
const initialJs = referenced.filter((f) => f.endsWith('.js'));
const initialCss = referenced.filter((f) => f.endsWith('.css'));

const assets = files(join(dist, 'assets')).filter((f) => /\.(js|css)$/.test(f));
const sizes = new Map(assets.map((f) => [relative(dist, f).replaceAll('\\', '/'), gz(f)]));
const sum = (list) => list.reduce((total, f) => total + (sizes.get(f) ?? 0), 0);

const initialJsSize = sum(initialJs);
const initialCssSize = sum(initialCss);
const lazyAll = [...sizes].filter(([f]) => f.endsWith('.js') && !initialJs.includes(f));
const emoji = lazyAll.filter(([f]) => EMOJI_LOCALE.test(f));
const lazy = lazyAll.filter(([f]) => !EMOJI_LOCALE.test(f));
const total = [...sizes.values()].reduce((a, b) => a + b, 0);

const failures = [];
const line = (label, size, budget) => {
  const over = kb(size) > budget;
  if (over) failures.push(`${label} : ${kb(size).toFixed(1)} Ko > ${budget} Ko`);
  console.log(`${over ? '✗' : '✓'} ${label.padEnd(34)} ${fmt(size)}   budget ${budget} Ko`);
};

console.log('Poids gzip de l’application (R35)\n');
line('Chargement initial — JavaScript', initialJsSize, BUDGET.initialJs);
line('Chargement initial — CSS', initialCssSize, BUDGET.initialCss);

console.log('\nMorceaux chargés à la demande, du plus lourd au plus léger :');
const budgetFor = (file) =>
  Object.entries(BUDGET.heavy).find(([name]) => file.includes(`/${name}-`))?.[1] ?? BUDGET.chunk;
lazy.sort((a, b) => b[1] - a[1]);
lazy.forEach(([file, size], index) => {
  const budget = budgetFor(file);
  const over = kb(size) > budget;
  if (over) failures.push(`${file} : ${kb(size).toFixed(1)} Ko > ${budget} Ko`);
  if (index < 12 || over)
    console.log(`${over ? '✗' : ' '} ${fmt(size)}  ${file}   (budget ${budget} Ko)`);
});
console.log(
  `  ${lazy.length} morceaux ; budget ${BUDGET.chunk} Ko chacun, sauf éditeur et calendrier.`,
);
const emojiMax = Math.max(0, ...emoji.map(([, size]) => size));
console.log(
  `\nDonnées d'emojis de l'éditeur : ${emoji.length} langues, la plus lourde ${kb(emojiMax).toFixed(1)} Ko\n` +
    '  (une seule est téléchargée, celle de la langue active, à l’ouverture de l’éditeur).',
);
console.log(`Total sur disque, pour information : ${kb(total).toFixed(0)} Ko gzip.`);

if (failures.length) {
  console.error(`\nBudget dépassé :\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('\nBudget respecté.');
