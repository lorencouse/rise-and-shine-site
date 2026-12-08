// Fills the per-city tables on first-light-dawn-sunrise.html from sun.js, the same sunrise maths
// the home page and the app use, so the page ships plain HTML that needs no script to read.
// Run after changing sun.js, the cities or the dates, and once a year so the figures stay current:
//   node scripts/twilight-tables.mjs [year]
// The year defaults to the current one. Times move by about a minute from one year to the next,
// so the page names the year the figures were worked out for rather than presenting them as fixed.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = fileURLToPath(new URL('..', import.meta.url));
const page = `${root}first-light-dawn-sunrise.html`;

// sun.js is a browser script; give it just enough of a document to load.
const ctx = { Math, Date, Intl, String, Object, document: { documentElement: { classList: { add() {} } }, addEventListener() {} } };
vm.createContext(ctx);
vm.runInContext(`${readFileSync(`${root}sun.js`, 'utf8')}\nthis.api = { sunEvent, CITIES, minutesInZone };`, ctx);
const { sunEvent, CITIES, minutesInZone } = ctx.api;

const YEAR = Number(process.argv[2] ?? new Date().getUTCFullYear());
if (!Number.isInteger(YEAR) || YEAR < 2000 || YEAR > 2100) throw new Error(`bad year: ${process.argv[2]}`);
const DATES = [['jun', 6, 21, '21 June'], ['dec', 12, 21, '21 December']];
const SHOWN = ['Singapore', 'Mumbai', 'Sydney', 'Los Angeles', 'New York', 'London', 'Stockholm', 'Reykjavík', 'Tromsø'];
// The sun's altitude at each moment: astronomical (first light), nautical, civil (dawn), sunrise.
const COLS = [-18, -12, -6, -0.833];

const clock = (min) => `${Math.floor(min / 60) % 12 || 12}:${String(min % 60).padStart(2, '0')}`;
const pad = (s) => '      ' + s;

function table(id, month, day, label) {
  const rows = [];
  for (const name of SHOWN) {
    const [, lat, lon, tz] = CITIES.find((c) => c[0] === name);
    const mins = COLS.map((alt) => { const ms = sunEvent(YEAR, month, day, lat, lon, alt, true); return ms === null ? null : minutesInZone(ms, tz); });
    // No crossing that morning: in local summer the sun never sinks that far all night,
    // in local winter it never climbs that high all day.
    const summer = (month === 6) === (lat > 0);
    const cells = mins.map((m, i) => {
      if (m !== null) return `<td>${clock(m)}</td>`;
      const word = !summer ? 'No sunrise' : i === COLS.length - 1 ? 'Midnight sun' : 'Never dark';
      return `<td class="none">${word}</td>`;
    });
    const gap = mins[0] !== null && mins[3] !== null ? `${mins[3] - mins[0]} min` : '–';
    rows.push(pad(`<tr><th scope="row">${name}</th>${cells.join('')}<td>${gap}</td></tr>`));
  }
  return [
    `<!-- generated:${id} by scripts/twilight-tables.mjs; do not edit by hand -->`,
    `<div class="table-wrap" role="region" aria-labelledby="cap-${id}" tabindex="0">`,
    `  <table class="data times">`,
    `    <caption id="cap-${id}">Morning of ${label}, local time (a.m.), worked out for ${YEAR}</caption>`,
    `    <thead><tr><th scope="col">City</th><th scope="col">First light <span>−18°</span></th><th scope="col">Nautical <span>−12°</span></th><th scope="col">Dawn <span>−6°</span></th><th scope="col">Sunrise</th><th scope="col">First light to sunrise</th></tr></thead>`,
    `    <tbody>`,
    ...rows,
    `    </tbody>`,
    `  </table>`,
    `</div>`,
    `<!-- /generated:${id} -->`,
  ].join('\n');
}

let html = readFileSync(page, 'utf8');
for (const [id, month, day, label] of DATES) {
  const re = new RegExp(`<!-- generated:${id}[\\s\\S]*?<!-- /generated:${id} -->`);
  if (!re.test(html)) throw new Error(`marker generated:${id} not found in ${page}`);
  html = html.replace(re, () => table(id, month, day, label));
}
writeFileSync(page, html);
console.log('updated', page, 'for', YEAR);
