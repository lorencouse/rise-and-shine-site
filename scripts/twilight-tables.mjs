// Fills the generated parts of the explainer pages from sun.js, the same sunrise maths the home
// page and the app use, so each page ships plain HTML that needs no script to read:
//   first-light-dawn-sunrise.html          the twilight tables for the two solstices of [year]
//   sunrise-later-after-shortest-day.html  the latest-sunrise table, the year chart and the dated
//                                          sentences for the winter named by WINTER below
// Run after changing sun.js, the cities or the dates, and once a year so the figures stay current:
//   node scripts/twilight-tables.mjs [year]
// The year defaults to the current one. Times move by about a minute from one year to the next,
// so the page names the year the figures were worked out for rather than presenting them as fixed.
// Each winter, also move WINTER on to the coming December (and its page's dates) before running it.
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
    `<div class="table-wrap" role="region" aria-labelledby="cap-${id}" tabindex="0">`,
    `  <table class="data times">`,
    `    <caption id="cap-${id}">Morning of ${label}, local time (a.m.), worked out for ${YEAR}</caption>`,
    `    <thead><tr><th scope="col">City</th><th scope="col">First light <span>−18°</span></th><th scope="col">Nautical <span>−12°</span></th><th scope="col">Dawn <span>−6°</span></th><th scope="col">Sunrise</th><th scope="col">First light to sunrise</th></tr></thead>`,
    `    <tbody>`,
    ...rows,
    `    </tbody>`,
    `  </table>`,
    `</div>`,
  ].join('\n');
}

// Swaps each <!-- generated:id --> … <!-- /generated:id --> block in a page for fresh output.
function fill(file, blocks) {
  let html = readFileSync(file, 'utf8');
  for (const [id, make] of blocks) {
    const re = new RegExp(`<!-- generated:${id}[\\s\\S]*?<!-- /generated:${id} -->`);
    if (!re.test(html)) throw new Error(`marker generated:${id} not found in ${file}`);
    // A time can end a sentence; don't double its full stop.
    const out = make().replace(/([ap])\.m\.\./g, '$1.m.');
    html = html.replace(re, () => `<!-- generated:${id} by scripts/twilight-tables.mjs; do not edit by hand -->\n${out}\n<!-- /generated:${id} -->`);
  }
  writeFileSync(file, html);
  console.log('updated', file);
}

fill(page, DATES.map(([id, month, day, label]) => [id, () => table(id, month, day, label)]));
console.log('  twilight tables worked out for', YEAR);


// ---- sunrise-later-after-shortest-day.html ----
// The winter to describe: the December solstice of WINTER and the weeks either side of it.
// juneSolsticeDay is the June solstice of the following year, for the chart.
const WINTER = { year: 2026, solsticeDay: 21, juneSolsticeDay: 21 };
const NORTH = ['Mumbai', 'Los Angeles', 'New York', 'Chicago', 'London', 'Berlin', 'Stockholm', 'Reykjavík', 'Tromsø'];
const CHART_CITY = 'New York';
const SOUTH_CITY = 'Sydney';
const later = `${root}sunrise-later-after-shortest-day.html`;

const DAY = 86400000;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ymd = (t) => { const d = new Date(t); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]; };
const dayName = (t) => { const [, m, d] = ymd(t); return `${d} ${MONTHS[m - 1]}`; };
const dayShort = (t) => { const [, m, d] = ymd(t); return `${d} ${MONTHS[m - 1].slice(0, 3)}`; };
const ampm = (min) => `${clock(min)} ${min < 720 ? 'a.m.' : 'p.m.'}`;
const cityOf = (name) => { const [, lat, lon, tz] = CITIES.find((c) => c[0] === name); return { name, lat, lon, tz }; };
// Standard (winter) time offset in minutes: the smaller of the January and July offsets.
function standardOffset(tz, y) {
  const off = (t) => { let o = minutesInZone(t, tz) - Math.floor((t % DAY) / 60000); if (o > 720) o -= 1440; if (o < -720) o += 1440; return o; };
  return Math.min(off(Date.UTC(y, 0, 15, 12)), off(Date.UTC(y, 6, 15, 12)));
}
// One day's sunrise and sunset for a city, as UTC ms (null in polar night or day).
const riseSet = (c, t) => { const [y, m, d] = ymd(t); return { t, rise: sunEvent(y, m, d, c.lat, c.lon, -0.833, true), set: sunEvent(y, m, d, c.lat, c.lon, -0.833, false) }; };
// Time of day in standard time, in fractional minutes, so near-equal days still compare.
const stdMin = (ms, off) => ((ms / 60000 + off) % 1440 + 1440) % 1440;
// Clock time shown on the page; the extremes all fall outside daylight saving, so it must match standard time.
function shown(ms, c, off) {
  const m = minutesInZone(ms, c.tz);
  if (m !== Math.floor(stdMin(ms, off))) throw new Error(`${c.name}: ${new Date(ms).toISOString()} falls in daylight saving; recheck the window`);
  return m;
}
const solstice = Date.UTC(WINTER.year, 11, WINTER.solsticeDay);
const span = (from, to) => { const out = []; for (let t = from; t <= to; t += DAY) out.push(t); return out; };
// 1 November to the end of February: the earliest sunset and latest sunrise at every northern city in the table.
const winterDays = span(Date.UTC(WINTER.year, 10, 1), Date.UTC(WINTER.year + 1, 1, 28));

function winterOf(name) {
  const c = cityOf(name), off = standardOffset(c.tz, WINTER.year);
  const days = winterDays.map((t) => riseSet(c, t));
  const polar = days.filter((d) => d.rise === null);
  if (polar.length) {
    const lastSet = days.filter((d) => d.t < polar[0].t && d.set !== null).at(-1);
    const firstRise = days.find((d) => d.t > polar.at(-1).t && d.rise !== null);
    return { c, off, polar: { lastSet, firstRise } };
  }
  const by = (key, sign) => days.reduce((a, d) => (sign * stdMin(d[key], off) > sign * stdMin(a[key], off) ? d : a));
  return { c, off, sol: days.find((d) => d.t === solstice), earliestSet: by('set', -1), latestRise: by('rise', 1), days };
}
const after = (t) => Math.round((t - solstice) / DAY);

function laterTable() {
  const rows = NORTH.map((name) => {
    const w = winterOf(name);
    if (w.polar) {
      const { lastSet, firstRise } = w.polar;
      return pad(`<tr><th scope="row">${name}</th><td class="none">Last sunset <span>${dayShort(lastSet.t)}</span></td><td class="none">Polar night</td><td class="none">First sunrise <span>${dayShort(firstRise.t)}</span></td><td>–</td></tr>`);
    }
    const cell = (d, key) => `<td>${clock(shown(d[key], w.c, w.off))} <span>${dayShort(d.t)}</span></td>`;
    return pad(`<tr><th scope="row">${name}</th>${cell(w.earliestSet, 'set')}<td>${clock(shown(w.sol.rise, w.c, w.off))}</td>${cell(w.latestRise, 'rise')}<td>${after(w.latestRise.t)} days</td></tr>`);
  });
  return [
    `<div class="table-wrap" role="region" aria-labelledby="cap-latest" tabindex="0">`,
    `  <table class="data times paired">`,
    `    <caption id="cap-latest">Winter ${WINTER.year}–${String(WINTER.year + 1).slice(2)}, local time</caption>`,
    `    <thead><tr><th scope="col">City</th><th scope="col">Earliest sunset <span>p.m.</span></th><th scope="col">Sunrise ${dayShort(solstice)} <span>shortest day</span></th><th scope="col">Latest sunrise <span>a.m.</span></th><th scope="col">After shortest day</th></tr></thead>`,
    `    <tbody>`,
    ...rows,
    `    </tbody>`,
    `  </table>`,
    `</div>`,
  ].join('\n');
}

function answer() {
  const w = winterOf(CHART_CITY);
  return `<p class="lede">Sunrise keeps getting later after the shortest day because solar noon drifts about half a minute later each day around the December solstice, while the length of the day barely changes. In ${CHART_CITY} the shortest day is ${dayName(solstice)} ${WINTER.year}, with sunrise at ${ampm(shown(w.sol.rise, w.c, w.off))}, but the latest sunrise is ${ampm(shown(w.latestRise.rise, w.c, w.off))} on ${dayName(w.latestRise.t)} ${ymd(w.latestRise.t)[0]}, ${after(w.latestRise.t)} days later.</p>`;
}

// How fast solar noon moves and how slowly the day grows in the week after the solstice.
function drift() {
  const w = winterOf(CHART_CITY);
  const week = w.days.filter((d) => d.t >= solstice && d.t <= solstice + 7 * DAY);
  const noon = (d) => (d.rise + d.set) / 2, len = (d) => d.set - d.rise;
  const noonSec = Math.round((noon(week.at(-1)) - noon(week[0]) - 7 * DAY) / 1000 / 7);
  const growSec = Math.round(Math.max(...week.slice(1).map((d, i) => len(d) - len(week[i]))) / 1000);
  return `<p>The numbers for ${CHART_CITY} show it. In the week after the shortest day, solar noon moves ${noonSec} seconds later every day. The day grows by at most ${growSec} seconds a day, and only half of that comes off the morning. So sunrise keeps getting later until the growing day catches up with the drift of noon, on ${dayName(w.latestRise.t)}.</p>`;
}

function dst() {
  const c = cityOf(CHART_CITY);
  // The last morning on daylight saving before the clocks go back, and the mornings either side of the spring change.
  const morning = (t) => minutesInZone(riseSet(c, t).rise, c.tz);
  const fall = span(Date.UTC(WINTER.year, 9, 25), Date.UTC(WINTER.year, 10, 10));
  const fallBack = fall.find((t, i) => i > 0 && morning(t) < morning(fall[i - 1]) - 30);
  const spring = span(Date.UTC(WINTER.year + 1, 2, 1), Date.UTC(WINTER.year + 1, 2, 31));
  const forward = spring.find((t, i) => i > 0 && morning(t) > morning(spring[i - 1]) + 30);
  const lastDst = fallBack - DAY, before = forward - DAY;
  const w = winterOf(CHART_CITY);
  return `<p>Clock changes move every sunrise by an hour, so they can matter more than the solstice. In ${CHART_CITY}, sunrise on ${dayName(lastDst)}, the last morning of daylight saving time, is ${ampm(morning(lastDst))}, already later than the January peak of ${ampm(shown(w.latestRise.rise, w.c, w.off))}. When the clocks go forward on ${dayName(forward)} ${ymd(forward)[0]}, sunrise jumps from ${ampm(morning(before))} to ${ampm(morning(forward))}. The latest sunrise in this article is the latest of the winter on standard time.</p>`;
}

function south() {
  const c = cityOf(SOUTH_CITY);
  const days = span(Date.UTC(WINTER.year, 9, 15), Date.UTC(WINTER.year + 1, 1, 15)).map((t) => riseSet(c, t));
  const loc = (ms) => minutesInZone(ms, c.tz);
  const earliestRise = days.reduce((a, d) => (d.rise < a.rise + (d.t - a.t) ? d : a));
  const latestSet = days.reduce((a, d) => (d.set > a.set + (d.t - a.t) ? d : a));
  const sol = days.find((d) => d.t === solstice);
  return `<p>South of the equator the December solstice is the longest day, and the same drift shows up the other way round. In ${SOUTH_CITY} the earliest sunrise is ${ampm(loc(earliestRise.rise))} on ${dayName(earliestRise.t)}, ${-after(earliestRise.t)} days before the solstice, and the latest sunset is ${ampm(loc(latestSet.set))} on ${dayName(latestSet.t)}, ${after(latestSet.t)} days after it. On the solstice itself, sunrise is ${ampm(loc(sol.rise))} and sunset ${ampm(loc(sol.set))} (daylight saving time).</p>`;
}

function alarm() {
  const w = winterOf(CHART_CITY);
  const rise = (t) => shown(w.days.find((d) => d.t === t).rise, w.c, w.off);
  const week = [solstice, solstice + 6 * DAY];
  return `<p>For a sunrise alarm, the shortest day is not the darkest morning. In ${CHART_CITY}, a Rise and Shine alarm set for sunrise rings at ${ampm(rise(week[0]))} on ${dayName(week[0])} and ${ampm(rise(week[1]))} on ${dayName(week[1])}, and keeps moving later until ${dayName(w.latestRise.t)}. It follows the real sunrise each morning, so you never have to reset it, and a wake window stops it ringing later than the time you choose.</p>`;
}

// Sunrise across a year, July to June, in standard time so daylight saving's one-hour jumps don't hide the curve.
function chart() {
  const c = cityOf(CHART_CITY), off = standardOffset(c.tz, WINTER.year);
  const from = Date.UTC(WINTER.year, 6, 1), to = Date.UTC(WINTER.year + 1, 5, 30);
  const pts = span(from, to).map((t) => ({ t, m: stdMin(riseSet(c, t).rise, off) }));
  const lo = Math.floor(Math.min(...pts.map((p) => p.m)) / 60) * 60, hi = Math.ceil(Math.max(...pts.map((p) => p.m)) / 60) * 60;
  const W = 360, H = 240, L = 44, R = 12, T = 16, B = 30;
  const x = (t) => L + ((t - from) / (to - from)) * (W - L - R);
  const y = (m) => T + ((hi - m) / (hi - lo)) * (H - T - B);
  const f = (n) => n.toFixed(1);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${f(x(p.t))} ${f(y(p.m))}`).join('');
  const grid = [], labels = [];
  for (let m = lo; m <= hi; m += 60) {
    grid.push(`<line class="grid" x1="${L}" x2="${W - R}" y1="${f(y(m))}" y2="${f(y(m))}"/>`);
    labels.push(`<text class="axis" x="${L - 6}" y="${f(y(m) + 4)}" text-anchor="end">${m / 60} am</text>`);
  }
  for (let i = 0; i < 12; i += 2) {
    const t = Date.UTC(WINTER.year, 6 + i, 1), [, mo] = ymd(t);
    labels.push(`<text class="axis" x="${f(x(t))}" y="${H - 10}" text-anchor="start">${MONTHS[mo - 1].slice(0, 3)}</text>`);
    grid.push(`<line class="tick" x1="${f(x(t))}" x2="${f(x(t))}" y1="${H - B}" y2="${H - B + 5}"/>`);
  }
  const latest = pts.reduce((a, p) => (p.t > solstice - 30 * DAY && p.t < solstice + 60 * DAY && p.m > a.m ? p : a), { m: -1 });
  const early = pts.filter((p) => p.t > Date.UTC(WINTER.year + 1, 2, 1)).reduce((a, p) => (p.m < a.m ? p : a));
  const sx = f(x(solstice));
  const desc = `Sunrise in ${CHART_CITY} from July ${WINTER.year} to June ${WINTER.year + 1}, in Eastern Standard Time. It is latest at ${ampm(Math.floor(latest.m))} on ${dayName(latest.t)}, ${after(latest.t)} days after the shortest day on ${dayName(solstice)}, and earliest at ${ampm(Math.floor(early.m))} standard time on ${dayName(early.t)}, ${Math.round((Date.UTC(WINTER.year + 1, 5, WINTER.juneSolsticeDay) - early.t) / DAY)} days before the longest day.`;
  return [
    `<figure class="chart">`,
    `  <svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="chart-title chart-desc">`,
    `    <title id="chart-title">Sunrise time in ${CHART_CITY} across the year</title>`,
    `    <desc id="chart-desc">${desc}</desc>`,
    `    ${grid.join('')}`,
    `    <line class="solstice" x1="${sx}" x2="${sx}" y1="${T}" y2="${H - B}"/>`,
    `    <text class="note" x="${f(+sx - 6)}" y="${T + 10}" text-anchor="end">Shortest day</text>`,
    `    <path class="line" d="${path}"/>`,
    `    <circle class="dot" cx="${f(x(latest.t))}" cy="${f(y(latest.m))}" r="4"/>`,
    `    <text class="note" x="${f(x(latest.t) + 7)}" y="${f(y(latest.m) - 10)}">Latest ${clock(Math.floor(latest.m))}, ${dayShort(latest.t)}</text>`,
    `    <circle class="dot" cx="${f(x(early.t))}" cy="${f(y(early.m))}" r="4"/>`,
    `    <text class="note" x="${f(x(early.t) - 8)}" y="${f(y(early.m) + 16)}" text-anchor="end">Earliest ${clock(Math.floor(early.m))}, ${dayShort(early.t)}</text>`,
    `    ${labels.join('')}`,
    `  </svg>`,
    `  <figcaption>Sunrise in ${CHART_CITY}, 1 July ${WINTER.year} to 30 June ${WINTER.year + 1}, in Eastern Standard Time all year. On the clock, add an hour while daylight saving time is on.</figcaption>`,
    `</figure>`,
  ].join('\n');
}

fill(later, [['answer', answer], ['drift', drift], ['latest', laterTable], ['chart', chart], ['dst', dst], ['south', south], ['alarm', alarm]]);
