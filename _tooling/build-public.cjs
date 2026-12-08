/* Build a PUBLIC cert app from its private merged app (gs-learning/certs/<cert>/study/practice-exam-merged).
 * PUBLIC = Microsoft-Learn-only (sourceBank 'microsoft-learn'). Every other bank is dropped.
 * Usage: node _tooling/build-public.cjs <cert>        e.g. node _tooling/build-public.cjs pl-900
 *
 * 2026-12-06 rewrite: all four pages (index, exam, study, learn) are now GENERATED from the private app
 * with public transforms, instead of exam.html/index.html being hand-maintained (they had drifted to an
 * old outline). Files are copied from an ALLOWLIST only, data files are filtered, and a LEAK GUARD scans
 * the finished folder and deletes nothing but fails the build (exit 1) if any private marker remains.
 * Run the guard alone: node _tooling/build-public.cjs <cert> --check
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const CERT = (process.argv[2] || '').toLowerCase();
const CHECK_ONLY = process.argv.includes('--check');
if (!/^[a-z]{2}-\d{3}$/.test(CERT)) { console.error('Usage: node build-public.cjs <cert> [--check]'); process.exit(1); }
const CERTS_ROOT = process.env.CERTS_ROOT || 'D:/Projects/gs-learning/certs';
const PRIV = `${CERTS_ROOT}/${CERT}/study/practice-exam-merged`;
const PUB = path.join(__dirname, '..', CERT);
const CU = CERT.toUpperCase();

// ---------------------------------------------------------------- leak guard
// Any of these in the public cert folder fails the build.
const FORBIDDEN = [
  [/skill\s*cert\s*pro/i, 'purchased bank name'],
  [/certi\s*ace/i, 'CertiAce bank name'],
  [/\bscp[-:]\d*/i, 'purchased-bank question id'],
  [/PURCHASED|COPYRIGHTED material/, 'purchased-bank notice'],
  [/third-party licensed|private Tests bank|Tests questions/i, 'private-bank copy'],
  [/PRIVATE:|private, gated|private and gated|Cloudflare Access/i, 'private-hub notice'],
  [/noindex/i, 'private noindex'],
  [/cloudflareaccess\.com|ms-certifications\.pages\.dev/i, 'private hub URL'],
  [/outlook\.dk|@outlook\.|@gmail\./i, 'personal email'],
  [/\/practice\//i, 'private practice/ path'],
  [/Welcome, Giulio|Hey Giulio/i, 'personal greeting'],
];
// Certs whose portal tour is published as TEXT ONLY (no screenshots, see step 5).
// For any other cert the tour stays private and every link to it is stripped.
const TOUR_PUBLIC = new Set(['pl-900']);
const TOUR = TOUR_PUBLIC.has(CERT);
if (!TOUR) FORBIDDEN.push([/portal-tour/i, 'portal tour link (not public for this cert)', /\.html$/]);
function guard() {
  const problems = [];
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) return walk(p);
    if (!/\.(html|js|css|json|md|txt)$/i.test(e.name)) { problems.push(`${p}: file type not on the allowlist`); return; }
    const s = fs.readFileSync(p, 'utf8');
    for (const [re, why, only] of FORBIDDEN) {
      if (only && !only.test(e.name)) continue;
      const m = s.match(re);
      if (m) problems.push(`${path.relative(PUB, p)}: ${why}: "${s.slice(Math.max(0, m.index - 40), m.index + 40).replace(/\s+/g, ' ')}"`);
    }
  });
  walk(PUB);
  // data-level checks
  const ctx = {}; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(PUB, 'js/questions.combined.js'), 'utf8') + '\nthis.Q=COMBINED_QUESTIONS;', ctx);
  const bad = ctx.Q.filter(q => q.sourceBank !== 'microsoft-learn');
  if (bad.length) problems.push(`questions.combined.js: ${bad.length} questions not from microsoft-learn`);
  const ids = new Set(ctx.Q.map(q => q.id));
  if (fs.existsSync(path.join(PUB, 'js/insights.js'))) {
    vm.runInContext(fs.readFileSync(path.join(PUB, 'js/insights.js'), 'utf8') + '\nthis.I=INSIGHTS;', ctx);
    for (const [id, x] of Object.entries(ctx.I.q)) {
      if (!ids.has(id)) problems.push(`insights.js: entry for unknown question ${id}`);
      for (const s of x.sameAs || []) if (!ids.has(s)) problems.push(`insights.js: ${id} sameAs ${s} not public`);
    }
    for (const [gid, g] of Object.entries(ctx.I.groups)) for (const i of g.ids) if (!ids.has(i)) problems.push(`insights.js: group ${gid} lists ${i}`);
  }
  return { problems, count: ctx.Q.length };
}
function report(r) {
  if (r.problems.length) {
    console.error(`LEAK GUARD FAILED for ${CU} (${r.problems.length}):`);
    r.problems.slice(0, 60).forEach(p => console.error('  - ' + p));
    process.exit(1);
  }
  console.log(`leak guard OK for ${CU}: ${r.count} questions, all microsoft-learn, no private markers`);
}
if (CHECK_ONLY) { report(guard()); process.exit(0); }

// ---------------------------------------------------------------- build
if (!fs.existsSync(PRIV)) { console.error('No private merged app at', PRIV); process.exit(1); }
const read = f => fs.readFileSync(path.join(PRIV, f), 'utf8');
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(PUB, f)), { recursive: true }); fs.writeFileSync(path.join(PUB, f), s); };
// Start clean so nothing stale (or removed from the allowlist) survives.
// Empties the folder rather than removing it (Windows refuses to remove a folder a shell is sitting in).
fs.mkdirSync(PUB, { recursive: true });
for (const e of fs.readdirSync(PUB)) fs.rmSync(path.join(PUB, e), { recursive: true, force: true });

// A required replacement: fails loudly if the private page changed shape, instead of silently leaking.
function must(s, re, to, what) {
  if (!re.test(s)) throw new Error(`transform did not match (${what}); check the private page`);
  return s.replace(re, to);
}

// 1. Data: questions filtered to microsoft-learn.
const ctx = {}; vm.createContext(ctx);
vm.runInContext(read('js/questions.combined.js') + '\nthis.Q=COMBINED_QUESTIONS;', ctx);
const pub = ctx.Q.filter(q => q.sourceBank === 'microsoft-learn');
const ids = new Set(pub.map(q => q.id));
write('js/questions.combined.js',
  `/*\n * ${CU} PUBLIC bank: original questions written from Microsoft Learn. No third-party content.\n */\n` +
  'const COMBINED_QUESTIONS = ' + JSON.stringify(pub) + ';\nconst COMBINED_CASES = {};\nconst COMBINED_FOCUS = {};\n');

// 2. Insights (question patterns + exam tips), filtered to public questions. Groups with no public
//    question are dropped; "sameAs" links to non-public questions are removed.
let insightsNote = 'no insights';
if (fs.existsSync(path.join(PRIV, 'js/insights.js'))) {
  vm.runInContext(read('js/insights.js') + '\nthis.I=INSIGHTS;', ctx);
  const I = ctx.I, out = { groups: {}, q: {} };
  for (const [gid, g] of Object.entries(I.groups)) {
    const keep = g.ids.filter(i => ids.has(i));
    if (keep.length) out.groups[gid] = Object.assign({}, g, { ids: keep });
  }
  for (const [id, x] of Object.entries(I.q)) {
    if (!ids.has(id) || !out.groups[x.g]) continue;
    const y = Object.assign({}, x);
    if (y.sameAs) { y.sameAs = y.sameAs.filter(i => ids.has(i)); if (!y.sameAs.length) delete y.sameAs; }
    out.q[id] = y;
  }
  for (const k of Object.keys(I)) if (!['groups', 'q'].includes(k)) out[k] = I[k];
  write('js/insights.js', `/* ${CU} question patterns + exam tips (public build: original questions only). */\nconst INSIGHTS = ${JSON.stringify(out)};\n`);
  insightsNote = `${Object.keys(out.groups).length}/${Object.keys(I.groups).length} pattern groups, ${Object.keys(out.q).length} question notes`;
}

// 3. Engines + original study assets (allowlist). Comment lines naming private banks are dropped and
//    private-bank code paths are renamed (they never run: the public bank has no such questions).
const JS = ['app.js', 'study-app.js', 'learn-app.js', 'copy-util.js', 'qtypes.js', 'mastery.js', 'study-guide.js', 'questions.js', 'study-questions.js'];
function publicJs(s, f) {
  s = s.split('\n').filter(l => !/medium\.com\/@giulio_91720/.test(l))
    .filter(l => !(/^\s*(\/\/|\*|\/\*)/.test(l) && /skillcertpro|certiace|purchased|private|gated/i.test(l))).join('\n');
  if (f === 'study-app.js') s = s.replace(/\s*\{ key: 'skillcertpro'[^}]*\},/, '').replace(/\s*\{ key: 'certiace'[^}]*\},/, '');
  if (f === 'learn-app.js') s = s.replace(/href="\.\.\/portal-tour\//g, 'href="portal-tour/');
  return s.replace(/'scp:'/g, "'x-b:'").replace(/SkillCertPro/g, 'Tests').replace(/skillcertpro/g, 'bankb')
    .replace(/CertiAce/g, 'Ext').replace(/certiace/g, 'bankc');
}
for (const f of JS) if (fs.existsSync(path.join(PRIV, 'js', f))) write('js/' + f, publicJs(read('js/' + f), f));
write('css/styles.css', read('css/styles.css'));

// 4. Pages, generated from the private ones.
function publicHtml(h) {
  h = must(h, /\s*<!-- PRIVATE:[\s\S]*?-->/, '', 'PRIVATE comment');
  // Private hub links row (Udemy, cram plan, tour...) written by _hub/_tooling/build-landing.js.
  h = h.replace(/\s*<!-- HUB-LINKS:START -->[\s\S]*?<!-- HUB-LINKS:END -->/g, '');
  h = h.replace(/\s*<meta name="robots" content="noindex, nofollow">/g, '');
  h = h.replace(/(<a id="hub-home" href=)"\/"/g, '$1"../"').replace(/href="\/"/g, 'href="../"');
  h = h.replace(/href="videos\.html"/g, 'href="../videos/"');
  h = TOUR ? h.replace(/"\.\.\/portal-tour\//g, '"portal-tour/')
    : h.replace(/\s*<a href="\.\.\/portal-tour\/"[^>]*>[^<]*<\/a>/g, '').replace(/\s*<script src="\.\.\/portal-tour\/tour\.js"><\/script>/g, '');
  h = h.replace(/\s*\/\/ Copy is enabled:[^\n]*/g, '');
  return h;
}
const pages = {};
for (const f of ['index.html', 'exam.html', 'study.html', 'learn.html']) pages[f] = publicHtml(read(f));

// exam.html: one source in public, so the source and set pickers become hidden fixed selects.
pages['exam.html'] = must(pages['exam.html'],
  /<label[^>]*>Question source<\/label>[\s\S]*?<select id="opt-set"[\s\S]*?<\/select>/,
  `<p class="text-xs text-gray-400 mb-4">${pub.length} practice questions, original and written from Microsoft Learn.</p>\n` +
  '      <select id="opt-source" class="hidden"><option value="all" selected>all</option></select>\n' +
  '      <select id="opt-set" class="hidden"><option value="all" selected>all</option></select>', 'exam source/set pickers');
pages['exam.html'] = pages['exam.html'].replace(/Skip [^<]*\(retired\)/, 'Skip retired questions');

// index.html: public wording (no private bank, free, open).
pages['index.html'] = pages['index.html']
  .replace(/Combines original Microsoft-Learn-based questions with a large private Tests bank, tagged/,
    'Original, scenario-based questions written from Microsoft Learn and tagged')
  .replace(/: filter by source, domain, or sub-skill\./, ': filter by domain or sub-skill.')
  .replace(/Microsoft-Learn questions are original; Tests questions are tagged to the ([^<]*)/,
    'Every question is original, written from Microsoft Learn and tagged to the $1')
  .replace(/Personal study tool\. The Microsoft-Learn-based questions are original work/, 'Free study tool. All questions are original work')
  .replace(/ Test questions are third-party licensed material included for private study only: never redistributed\./, '')
  .replace(/; access is private and gated\./, '.');
for (const [f, h] of Object.entries(pages)) write(f, h);

// 5. Portal tour (only for TOUR_PUBLIC certs), TEXT ONLY. Microsoft's "Use of Microsoft Copyrighted Content"
//    (microsoft.com/legal/intellectualproperty/copyright/permissions) allows screenshots only unaltered, whole,
//    without third-party content and not of preview/beta screens, so the annotated lab screenshots stay private.
//    Each <figure> becomes a one-line "In the portal" note made from its caption.
let tourNote = 'portal tour private';
if (TOUR) {
  const T = `${CERTS_ROOT}/${CERT}/study/portal-tour`;
  const priv = `https://ms-certifications\\.pages\\.dev/${CERT}/study/practice-exam-merged/`;
  let t = fs.readFileSync(path.join(T, 'index.html'), 'utf8');
  t = must(t, /\s*<!-- PRIVATE:[\s\S]*?-->/, '', 'tour PRIVATE comment');
  t = t.replace(/\s*<meta name="robots" content="noindex, nofollow">/g, '');
  t = must(t, new RegExp(priv + '(exam|learn)\\.html', 'g'), '../$1.html', 'private practice links');
  t = must(t, /"\.\.\/practice-exam-merged\/learn\.html"/g, '"../learn.html"', 'study guide link');
  t = must(t, /\s*<script src="\.\.\/\.\.\/\.\.\/_hub\/lightbox\.js"[^>]*><\/script>/, '', 'lightbox script');
  t = t.replace(/Total agents 377/g, 'Total agents');
  const figs = (t.match(/<figure>/g) || []).length;
  t = t.replace(/<figure>[\s\S]*?<figcaption>([\s\S]*?)<\/figcaption><\/figure>/g,
    '<p class="seen"><span>In the portal</span>$1</p>');
  if (/<figure|<img/i.test(t)) throw new Error('tour still has a figure/img after the text-only transform');
  t = must(t, /Screenshots were taken in a lab environment in November 2026; other projects and contact details are blurred\./,
    'This public edition is text only: follow the steps in your own environment to see each screen. Portal walkthrough done in a lab environment in November 2026.',
    'screenshot intro');
  t = must(t, /(figcaption \{[^}]*\})/, '$1\n.seen { font-size: .9rem; color: var(--muted); background: #fff; border: 1px solid var(--line); border-radius: 10px; padding: 10px 14px; margin: 14px 0 }\n.seen span { display: inline-block; font-weight: 600; color: var(--accent); margin-right: 8px }',
    'tour css');
  write('portal-tour/index.html', t);
  write('portal-tour/tour.js', fs.readFileSync(path.join(T, 'tour.js'), 'utf8'));
  tourNote = `portal tour: text only, ${figs} screenshots turned into "In the portal" notes`;
}
console.log(tourNote);

console.log(`${CU} public build: ${pub.length} questions (of ${ctx.Q.length} private), ${insightsNote}`);
report(guard());
console.log('Next: review the pages, update the cert card in ../index.html (question count), commit and push.');
