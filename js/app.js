/* Where the rain goes: page script. */
{
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const osReduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let motionOff = false;
try { motionOff = localStorage.getItem('wtrg-motion') === 'off'; } catch (e) { /* storage unavailable */ }
let reduce = osReduce || motionOff;
const motionHooks = []; // each runs with the new reduce value
if (reduce) document.documentElement.classList.add('no-motion');
const hasGsap = typeof window.gsap !== 'undefined';
const hasST = hasGsap && typeof window.ScrollTrigger !== 'undefined';
if (hasST) gsap.registerPlugin(ScrollTrigger);
const store = {
  get: (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
};
/* Double-bracketed source keys in page-script text becomes author-year links to the source list (js/refs.js, built by build.py) */
const REFS = window.WTRG_REFS || {};
const cites = (s) => s.replace(/\[\[([\w;]+)\]\]/g, (m, ks) => '(' + ks.split(';').map((k) => `<a class="cite" href="#ref-${k}">${REFS[k] || k}</a>`).join('; ') + ')');
// clears everything this site saved in this browser (keys start with "wtrg-"), for shared computers
const startFresh = () => {
  if (!window.confirm('Clear everything this site saved in this browser (lab, prediction, quick checks, and written answers)?')) return;
  try { Object.keys(localStorage).filter((k) => k.startsWith('wtrg-')).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* storage unavailable */ }
  location.reload();
};
let fitSummary = ''; // the fit finder's current ranking, added to the Apply-it copy
const copyText = (text, onOk, onFail) => {
  try { navigator.clipboard.writeText(text).then(onOk, onFail); } catch (e) { onFail(); }
};

/* ---------- smooth scroll: one loop, driven by GSAP ---------- */
let lenis = null;
let tick = null;
const startLenis = () => {
  if (lenis || !hasGsap || typeof window.Lenis === 'undefined') return;
  lenis = new Lenis({ autoRaf: false, allowNestedScroll: true, lerp: 0.12 });
  if (hasST) lenis.on('scroll', ScrollTrigger.update);
  tick = (t) => { if (lenis) lenis.raf(t * 1000); };
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);
};
const stopLenis = () => {
  if (!lenis) return;
  gsap.ticker.remove(tick);
  lenis.destroy();
  lenis = null;
};
if (!reduce) startLenis();

/* ---------- in-page links: land below the sticky header, with or without smooth scroll ---------- */
const headerH = () => { const t = $('.top'); return t && getComputedStyle(t).position === 'sticky' ? t.offsetHeight : 0; };
const jumpTo = (el, smooth) => {
  const y = Math.max(0, el.getBoundingClientRect().top + window.scrollY - headerH() - 12);
  if (lenis && smooth) lenis.scrollTo(y, { duration: 1 });
  else window.scrollTo({ top: y });
};
const openSources = () => { const d = $('#srcList'); if (d) d.open = true; };
const goTo = (id) => {
  const el = document.getElementById(id);
  if (!el) return;
  if (id === 'sources' || id.startsWith('ref-')) openSources();
  try {
    history.replaceState({ y: window.scrollY }, '');
    history.pushState({}, '', '#' + id);
  } catch (err) { /* sandboxed frame */ }
  jumpTo(el, true);
  if (el.id === 'main') el.focus({ preventScroll: true });
};
window.addEventListener('popstate', (e) => {
  const y = e.state && typeof e.state.y === 'number' ? e.state.y : null;
  if (y !== null) {
    // the browser may restore its own position after this event, so set ours again once it has
    const go = () => { if (lenis) lenis.scrollTo(y, { immediate: true }); else window.scrollTo(0, y); };
    go(); requestAnimationFrame(go); setTimeout(go, 120);
    return;
  }
  const id = decodeURIComponent(location.hash.slice(1));
  const el = id && document.getElementById(id);
  if (el) jumpTo(el, false);
});

// source pop-up: a citation shows its reference in place, so the reader keeps their spot
const pop = document.createElement('div');
pop.className = 'refpop';
pop.id = 'refpop';
pop.setAttribute('role', 'dialog');
pop.setAttribute('aria-label', 'Source');
pop.hidden = true;
pop.innerHTML = '<div class="refpop-body"></div><div class="row"><a href="#sources" class="refpop-all">See all sources</a><button type="button" class="btn quiet refpop-x">Close</button></div>';
document.body.appendChild(pop);
let popFrom = null;
const closePop = (refocus) => {
  if (pop.hidden) return;
  pop.hidden = true;
  if (refocus && popFrom) popFrom.focus();
  popFrom = null;
};
pop.querySelector('.refpop-x').addEventListener('click', () => closePop(true));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePop(true); });
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || e.defaultPrevented) { if (!pop.hidden && !e.target.closest('#refpop')) closePop(false); return; }
  const id = decodeURIComponent(a.getAttribute('href').slice(1));
  if (a.classList.contains('cite')) {
    const li = document.getElementById(id);
    if (!li) return;
    e.preventDefault();
    pop.querySelector('.refpop-body').innerHTML = li.innerHTML;
    pop.querySelector('.refpop-all').setAttribute('href', '#' + id);
    pop.hidden = false;
    popFrom = a;
    pop.querySelector('.refpop-x').focus({ preventScroll: true });
    return;
  }
  if (!document.getElementById(id)) return;
  e.preventDefault();
  closePop(false);
  goTo(id);
});

/* ---------- motion switch (the OS setting always wins) ---------- */
{
  const btn = $('#motionBtn');
  const paint = () => {
    btn.setAttribute('aria-checked', String(!reduce));
    btn.querySelector('b').textContent = reduce ? 'Off' : 'On';
  };
  if (osReduce) { btn.disabled = true; btn.title = 'Your device is set to reduce motion, so animations stay off'; }
  btn.addEventListener('click', () => {
    // keep the reader's place: remember which block is at the top of the screen and where
    const probeY = Math.min(window.innerHeight - 1, headerH() + 80);
    let keep = document.elementFromPoint(window.innerWidth / 2, probeY);
    if (keep && (keep === document.body || keep === document.documentElement || keep.closest('.pin-spacer'))) keep = null;
    const before = keep ? keep.getBoundingClientRect().top : 0;
    motionOff = !motionOff;
    reduce = osReduce || motionOff;
    try { localStorage.setItem('wtrg-motion', motionOff ? 'off' : 'on'); } catch (e) { /* storage unavailable */ }
    document.documentElement.classList.toggle('no-motion', reduce);
    if (reduce) stopLenis(); else startLenis();
    motionHooks.forEach((fn) => fn(reduce));
    paint();
    // layout settles over a few frames (pin spacer removal, scroll anchoring), so re-check briefly
    // stop correcting the moment the reader scrolls, taps, or uses the keyboard
    let userMoved = false;
    const stop = () => { userMoved = true; };
    ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((ev) => window.addEventListener(ev, stop, { once: true, passive: true }));
    setTimeout(() => ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((ev) => window.removeEventListener(ev, stop)), 1200);
    const restore = () => {
      if (userMoved) return;
      const d = keep.getBoundingClientRect().top - before;
      if (Math.abs(d) > 1) { if (lenis) lenis.scrollTo(window.scrollY + d, { immediate: true }); else window.scrollTo(0, window.scrollY + d); }
    };
    if (keep) { requestAnimationFrame(restore); [120, 350, 700, 1100].forEach((t) => setTimeout(restore, t)); }
  });
  paint();
}

/* ---------- looping water: runs while a figure is on screen and motion is on ----------
   The Animations switch in the header pauses it (WCAG 2.2.2); off-screen figures pause to save battery. */
const loopWhileVisible = (el, cls) => {
  let seen = !('IntersectionObserver' in window);
  const apply = () => el.classList.toggle(cls, seen && !reduce);
  if (!seen) new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; apply(); }, { rootMargin: '120px' }).observe(el);
  apply();
  motionHooks.push(apply);
};

/* ---------- hero ---------- */
{
  let rain = '';
  for (let i = 0; i < 48; i++) {
    const x = (i * 337) % 1580 + 10;
    const y = (i * 61) % 360;
    const dur = 0.9 + ((i * 7) % 5) * 0.08;
    const del = ((i * 13) % 10) / 10;
    rain += `<line class="drop" x1="${x}" y1="${y}" x2="${x - 8}" y2="${y + 28}" style="animation-duration:${dur}s;animation-delay:-${del}s"/>`;
  }
  $('#drops').innerHTML = rain;
  const scene = $('#scene');
  scene.classList.remove('raining');
  loopWhileVisible(scene, 'raining');

  const caps = {
    gray: 'Paved street: roofs and pavement shed almost every drop, so the drain carries most of the storm.',
    green: 'Green street: the green roof holds the first rain, the rain garden takes the roof water, permeable paving and a tree pit soak up the street, and only the overflow reaches the drain.'
  };
  const setMode = (green, animate) => {
    $('#mGray').setAttribute('aria-pressed', String(!green));
    $('#mGreen').setAttribute('aria-pressed', String(green));
    $('#sceneCap').textContent = green ? caps.green : caps.gray;
    const d = animate && !reduce && hasGsap ? 0.8 : 0;
    // the rendered water (film, gutter, wet soil) changes with the picture; the overlay's
    // moving glints, seeping drops, and rising vapor switch with it
    const shows = ['#gGreen', '#flowGreen', '#lGreen'];
    if (hasGsap) {
      gsap.to(shows.join(','), { opacity: green ? 1 : 0, duration: d, ease: 'power2.out' });
      gsap.to('#flowPaved', { opacity: green ? 0 : 1, duration: d, ease: 'power2.out' });
    } else {
      shows.forEach((s) => $$(s).forEach((el) => (el.style.opacity = green ? 1 : 0)));
      $('#flowPaved').style.opacity = green ? 0 : 1;
    }
    $('#lRun').textContent = green ? 'Overflow only' : 'Runoff to drain';
  };
  $('#mGray').addEventListener('click', () => setMode(false, true));
  $('#mGreen').addEventListener('click', () => setMode(true, true));
  setMode(false, false);
}

/* ---------- water budget ---------- */
{
  const stages = [
    { b: 'Natural ground cover', note: 'Forest or meadow: half the rain soaks in, plants return 40 percent to the air, and only 10 percent runs off.' },
    { b: '75 to 100% hard surface', note: 'A dense city center: 55 percent runs off, 30 percent returns to the air, and only 5 percent soaks deep enough to reach the groundwater.' }
  ];
  const flows = [
    { l: 'Returns to the air (evaporation and plants)', c: 'f-et', v: [40, 30] },
    { l: 'Runs off the surface', c: 'f-run', v: [10, 55] },
    { l: 'Soaks into shallow soil', c: 'f-sh', v: [25, 10] },
    { l: 'Soaks deep, down to groundwater', c: 'f-dp', v: [25, 5] }
  ];
  const last = stages.length - 1;
  $('#stages').innerHTML = stages.map((s, i) => `<button type="button" data-i="${i}" aria-pressed="${i === 0}">${s.b}</button>`).join('');
  $('#bars').innerHTML = flows.map((f) => `<div class="brow"><span class="blab">${f.l}</span><div class="btrack"><div class="bfill ${f.c}"></div></div><span class="bval">0%</span></div>`).join('');
  const fills = $$('#bars .bfill'), vals = $$('#bars .bval'), btns = $$('#stages button');
  let shown = -1;
  // only the two verified stages are ever shown; the bars animate between them, the numbers never do
  const setStage = (n) => {
    if (n === shown) return;
    shown = n;
    flows.forEach((fl, k) => {
      fills[k].style.width = fl.v[n] + '%';
      vals[k].textContent = fl.v[n] + '%';
    });
    btns.forEach((b, j2) => b.setAttribute('aria-pressed', String(j2 === n)));
    $('#stageNote').textContent = stages[n].note;
  };
  setStage(0);

  let pinST = null, mm = null;
  const hint = $('#scrollHint');
  const enablePin = () => {
    if (!hasST || mm) return;
    mm = gsap.matchMedia();
    mm.add('(min-width: 900px) and (prefers-reduced-motion: no-preference)', () => {
      pinST = ScrollTrigger.create({
        trigger: '#budget', start: 'top top', end: '+=400', pin: true,
        onUpdate: (self) => setStage(self.progress < 0.5 ? 0 : last)
      });
      hint.hidden = false;
      return () => { pinST = null; hint.hidden = true; };
    });
  };
  const disablePin = () => {
    if (!mm) return;
    mm.revert();
    mm = null; pinST = null; hint.hidden = true;
    if (hasST) ScrollTrigger.refresh();
  };
  if (!reduce) enablePin();
  motionHooks.push((r) => (r ? disablePin() : enablePin()));
  btns.forEach((b) => b.addEventListener('click', () => {
    const i = +b.dataset.i;
    setStage(i);
    if (pinST && pinST.isActive) {
      const y = i === 0 ? pinST.start : pinST.end - 1;
      if (lenis) lenis.scrollTo(y, { duration: 0.8 }); else window.scrollTo({ top: y });
    }
  }));
}

/* ---------- toolkit ---------- */
{
  // rendered low-poly figures live in <template id="art-..."> elements (art/make_kit_overlays.py)
  const art = {};
  ['rg', 'sw', 'gr', 'pp', 'wl', 'tr'].forEach((k) => {
    const t = document.getElementById('art-' + k);
    art[k] = t ? t.innerHTML : '';
  });

  const mechs = ['Slows', 'Stores', 'Soaks in', 'Cleans', 'Returns to air'];
  const words = ['None', 'Some', 'Strong'];
  const kit = [
    { k: 'rg', slug: 'rain-garden', aka: 'bioretention cell, bioretention basin', n: 'Rain garden', m: [2, 2, 2, 2, 1],
      how: 'A shallow planted basin collects runoff from roofs and pavement and filters it through a mix of soil, sand, or gravel. The water then soaks into the ground or leaves through an underdrain [[epa2021a]].',
      where: 'Parking lot islands, road edges, intersections, and yards. It usually covers about 5 to 10 percent of the paved area that drains to it [[epa2021a]].',
      ev: 'Across 20 monitored systems, runoff volume fell by 56 percent on average with an underdrain and 89 percent without one [[epa2021a]]. In laboratory tests, filtering highway runoff through bioretention soil stopped it from killing young coho salmon [[mcintyre2015]].',
      watch: 'Water should pass through within about 24 to 48 hours, so slow soils need an underdrain [[epa2021a]]. Heavy sediment clogs the surface, and soil mixes rich in phosphorus can leak it [[epa2021a;hunt2006]].' },
    { k: 'sw', slug: 'bioswale', aka: 'vegetated swale, grass swale, dry swale', n: 'Bioswale', m: [2, 1, 1, 1, 1],
      how: 'A shallow vegetated channel carries runoff while its plants slow the flow, so sediment settles and some water soaks in. A bioswale adds an engineered soil bed, like a long rain garden [[epa2021b]].',
      where: 'The long sides of parking lots, road edges, and medians, on slopes of about 1 to 2 percent [[epa2021b]].',
      ev: 'Grassy highway medians removed more than 85 percent of suspended solids [[barrett1998]]. Beside a Maryland highway, swales absorbed all the runoff in half of 52 storms [[davis2012swale]].',
      watch: 'In large storms swales mostly convey water, with little volume reduction [[davis2012swale]]. Steeper ground needs check dams, and runoff from hot spots such as gas stations must go elsewhere [[epa2021b]].' },
    { k: 'gr', slug: 'green-roof', aka: 'vegetated roof, living roof, ecoroof', n: 'Green roof', m: [2, 1, 0, 1, 2],
      how: 'Plants grow in a thin engineered medium over a filter mat, a drainage layer, and a waterproof membrane. The medium stores rain, and the plants return much of it to the air [[epa2021c]].',
      where: 'Flat or gently sloped roofs, on new or existing buildings, especially in dense areas with no free ground [[epa2021c]].',
      ev: 'A vegetated test roof retained 82.8 percent of rainfall, against 48.7 percent for a gravel roof [[vanwoert2005]]. Long-term simulations gave 19 to 59 percent retention across UK climates [[stovin2013]].',
      watch: 'The roof must carry the saturated weight [[epa2021c]]. Once the medium is full, big storms pass through, and median retention fell to 10 percent for storms larger than the 1-year event [[stovin2013]].' },
    { k: 'pp', slug: 'permeable-pavement', aka: 'porous asphalt, pervious concrete, permeable interlocking pavers', n: 'Permeable pavement', m: [2, 2, 2, 1, 0],
      how: 'Pavers with gravel-filled joints, porous asphalt, or pervious concrete let rain pass into a crushed stone base, which stores it while it soaks into the ground or drains away [[epa2021d]].',
      where: 'Parking lots, driveways, sidewalks, bike paths, and quiet local streets. It is not alive, but U.S. law counts it as green infrastructure [[epa2021d]].',
      ev: 'Reported runoff reductions range from 25 to 100 percent [[epa2021d]]. After six years of daily parking, virtually all rain passed through four test pavements, with almost no surface runoff [[brattebo2003]].',
      watch: 'Fine sediment clogs the surface, so keep muddy runoff off it and vacuum sweep it. It does not suit sites where hazardous materials are handled or spills are likely [[epa2021d]].' },
    { k: 'wl', slug: 'constructed-wetland', aka: 'stormwater wetland, treatment wetland', n: 'Constructed wetland', m: [2, 2, 1, 2, 2],
      how: 'Shallow pools and marsh plants hold runoff while settling and biological uptake remove pollutants, and the water leaves slowly downstream [[epa2021e]].',
      where: 'Parks and the low edges of developments. In humid regions it needs roughly 2 to 10 hectares of land draining to it to stay wet [[epa2021e]].',
      ev: 'In a national database, median suspended solids fell from 38.9 to 12.0 mg/L and E. coli from 780 to 170 per 100 mL between inflow and outflow [[epa2021e]].',
      watch: 'It takes about 3 to 5 percent of the land that drains to it, and the inlet forebay needs periodic dredging [[epa2021e]]. Mosquitoes breed where predators such as mosquitofish are missing [[hunt2006mosq]].' },
    { k: 'tr', slug: 'street-trees', aka: 'tree trenches, tree box filters, soil cells', n: 'Street trees and tree pits', m: [1, 1, 1, 1, 2],
      how: 'Leaves and bark catch rain, roots draw water out of the soil, and trees help water soak in [[berland2017]]. A tree pit or trench under the sidewalk also takes in street runoff [[grey2018]].',
      where: 'Sidewalks, plazas, and parking lots, once overhead lines and buried pipes have been checked [[epa2021a]].',
      ev: 'Two mature trees intercepted 15 and 27 percent of winter rain [[xiao2000]]. Tree pits on heavy clay cut modeled yearly runoff by 90 percent when sized at 2.5 to 8 percent of the paved area draining to them [[grey2018]].',
      watch: 'Canopies catch the most rain in small, gentle storms [[kuehler2017]]. Across all of Sacramento County, trees intercepted only 1.1 percent of the yearly rain [[xiao1998]].' }
  ];
  $('#tabs').innerHTML = kit.map((t, i) => `<button type="button" role="tab" id="tab-${t.k}" aria-controls="panel" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${t.n}</button>`).join('');
  const tabs = $$('#tabs button');
  const show = (i, animate) => {
    const t = kit[i];
    tabs.forEach((b, j) => { b.setAttribute('aria-selected', String(j === i)); b.tabIndex = j === i ? 0 : -1; });
    const panel = $('#panel');
    panel.setAttribute('aria-labelledby', 'tab-' + t.k);
    panel.innerHTML = `<div class="panel"><div>${art[t.k]}</div><div><h3>${t.n}</h3><p class="aka">Also called ${t.aka}.</p>
      <div class="mech">${t.m.map((v, j) => `<div class="mrow"><span>${mechs[j]}</span><span class="mbar" aria-hidden="true"><i class="${v > 0 ? 'on' : ''}"></i><i class="${v > 1 ? 'on' : ''}"></i></span><span>${words[v]}</span></div>`).join('')}</div>
      </div></div>
      <dl><div><dt>How it works</dt><dd>${cites(t.how)}</dd></div><div><dt>Where it fits</dt><dd>${cites(t.where)}</dd></div><div><dt>What studies found</dt><dd>${cites(t.ev)}</dd></div><div><dt>Watch out for</dt><dd>${cites(t.watch)}</dd></div></dl>
      <p class="small" style="margin-top:14px"><a href="solutions/${t.slug}.html">Read the full page on ${t.n.toLowerCase()}</a>, with its design checks, maintenance needs, and sources.</p>`;
    if (animate && hasGsap && !reduce) gsap.from(panel.firstElementChild, { opacity: 0, y: 8, duration: 0.3, ease: 'power2.out' });
  };
  tabs.forEach((b, i) => {
    b.addEventListener('click', () => show(i, true));
    b.addEventListener('keydown', (e) => {
      const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      let n = null;
      if (d) n = (i + d + tabs.length) % tabs.length;
      if (e.key === 'Home') n = 0;
      if (e.key === 'End') n = tabs.length - 1;
      if (n !== null) { e.preventDefault(); tabs[n].focus(); show(n, true); }
    });
  });
  show(0, false);
  // the panel keeps its class when the tab changes, so the new figure's water keeps moving
  loopWhileVisible($('#panel'), 'flowing');
}

/* ---------- block lab ---------- */
{
  const COLS = 8, ROWS = 6, N = COLS * ROWS, CELL = 100; // m2 per square
  const COV = {
    R: { n: 'Roof' }, P: { n: 'Street or parking' },
    L: { n: 'Lawn', cn: { A: 39, B: 61, C: 74, D: 80 } },
    T: { n: 'Trees', cn: { A: 30, B: 55, C: 70, D: 77 } },
    G: { n: 'Green roof' }, V: { n: 'Permeable pavement' }, B: { n: 'Rain garden' }
  };
  const ORDER = ['R', 'P', 'L', 'T', 'G', 'V', 'B'];
  const SOILS = [['A', 'Sandy (A)'], ['B', 'Loamy (B)'], ['C', 'Sandy clay loam (C)'], ['D', 'Clay (D)']];
  const PRESETS = {
    downtown: ['RRRPPRRR', 'RRRPPRRR', 'PPPPPPPP', 'RRRPPRRR', 'RRRPPRRR', 'RRTPPLRR'],
    suburb: ['LRRLLRRL', 'LRRLTRRT', 'PPPPPPPP', 'LRRLLRRL', 'TRRLTRRL', 'LLTLLLTL'],
    green: ['GGGVVRRR', 'GGGBBRRR', 'VVVPPVVV', 'RRRBBGGG', 'RRRVVGGG', 'RRTBBLRR'],
    grass: Array(6).fill('LLLLLLLL')
  };
  const DEF = { G: 15, V: 100, B: 300 };
  const MAXS = { G: 100, V: 400, B: 800 };
  // On slow soils (C and D) rain gardens and permeable pavement need underdrains (U.S. EPA, 2021a, 2021d).
  // The lab sends 44% of the water they capture to the drain through the underdrain: underdrained
  // bioretention averaged a 56% volume reduction (U.S. EPA, 2021a), and underdrain outflow from permeable
  // pavement over clay was 29-67% of rainfall (Fassman & Blackbourn, 2010).
  const UD = 0.44;
  const SLOW = { C: true, D: true };
  const KEY = 'wtrg-lab-v1';
  let st = { cells: PRESETS.downtown.join('').split(''), P: 50, soil: 'B', s: { ...DEF } };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && Array.isArray(saved.cells) && saved.cells.length === N && saved.cells.every((c) => COV[c])) {
      st.cells = saved.cells;
      if (saved.P >= 10 && saved.P <= 500) st.P = saved.P;
      if (COV.L.cn[saved.soil]) st.soil = saved.soil;
      if (saved.s) ['G', 'V', 'B'].forEach((k) => { if (Number.isFinite(saved.s[k])) st.s[k] = Math.min(MAXS[k], Math.max(0, saved.s[k])); });
    }
  } catch (e) { /* storage unavailable */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* ignore */ } };

  let ready = !!store.get('wtrg-guess-v1');
  let brush = 'B';
  const undo = [];

  // palette
  $('#palette').innerHTML = ORDER.map((k, i) => `<button type="button" role="radio" data-k="${k}" aria-checked="${k === brush}" tabindex="${k === brush ? 0 : -1}" title="Key ${i + 1}"><span class="sw cv-${k}"></span>${COV[k].n}</button>`).join('');
  const pal = $$('#palette button');
  const setBrush = (k, focus) => {
    brush = k;
    pal.forEach((b) => { const on = b.dataset.k === k; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); });
  };
  pal.forEach((b, i) => {
    b.addEventListener('click', () => setBrush(b.dataset.k));
    b.addEventListener('keydown', (e) => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (d) { e.preventDefault(); setBrush(ORDER[(i + d + ORDER.length) % ORDER.length], true); }
    });
  });

  // grid
  let html = '';
  for (let r = 0; r < ROWS; r++) {
    html += '<div role="row">';
    for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      html += `<div role="gridcell"><button type="button" class="cell" data-i="${i}" tabindex="${i === 0 ? 0 : -1}"></button></div>`;
    }
    html += '</div>';
  }
  const grid = $('#grid');
  grid.innerHTML = html;
  const cells = $$('.cell', grid);
  const drawCell = (i) => {
    const k = st.cells[i], r = Math.floor(i / COLS) + 1, c = (i % COLS) + 1;
    cells[i].className = 'cell cv-' + k;
    cells[i].setAttribute('aria-label', `Row ${r}, column ${c}: ${COV[k].n}`);
  };
  const pushUndo = () => { undo.push(st.cells.slice()); if (undo.length > 50) undo.shift(); $('#undo').disabled = false; };
  const paint = (i) => { if (ready && st.cells[i] !== brush) { st.cells[i] = brush; drawCell(i); update(); } };

  let painting = false, skipClick = false;
  grid.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.cell');
    if (!b || e.pointerType === 'touch') return;
    e.preventDefault();
    skipClick = true; painting = true;
    pushUndo(); paint(+b.dataset.i);
  });
  grid.addEventListener('pointermove', (e) => {
    if (!painting) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const b = el && el.closest && el.closest('.cell');
    if (b && grid.contains(b)) paint(+b.dataset.i);
  });
  window.addEventListener('pointerup', () => { if (painting) { painting = false; save(); } });
  grid.addEventListener('click', (e) => {
    const b = e.target.closest('.cell');
    if (!b) return;
    if (skipClick) { skipClick = false; return; }
    pushUndo(); paint(+b.dataset.i); save();
  });
  let focusI = 0;
  grid.addEventListener('keydown', (e) => {
    const b = e.target.closest('.cell');
    if (!b) return;
    const i = +b.dataset.i;
    let n = null;
    if (e.key === 'ArrowRight') n = Math.min(N - 1, i + 1);
    if (e.key === 'ArrowLeft') n = Math.max(0, i - 1);
    if (e.key === 'ArrowDown') n = Math.min(N - 1, i + COLS);
    if (e.key === 'ArrowUp') n = Math.max(0, i - COLS);
    if (e.key === 'Home') n = i - (i % COLS);
    if (e.key === 'End') n = i - (i % COLS) + COLS - 1;
    if (/^[1-7]$/.test(e.key)) { setBrush(ORDER[+e.key - 1]); e.preventDefault(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); doUndo(); return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pushUndo(); paint(i); save(); return; }
    if (n !== null) {
      e.preventDefault();
      cells[focusI].tabIndex = -1; focusI = n; cells[n].tabIndex = 0; cells[n].focus();
    }
  });
  grid.addEventListener('focusin', (e) => {
    const b = e.target.closest('.cell');
    if (b) { cells[focusI].tabIndex = -1; focusI = +b.dataset.i; b.tabIndex = 0; }
  });
  const doUndo = () => {
    if (!undo.length) return;
    st.cells = undo.pop();
    cells.forEach((_, i) => drawCell(i));
    $('#undo').disabled = !undo.length;
    update(); save();
  };
  $('#undo').addEventListener('click', doUndo);
  $$('[data-preset]').forEach((b) => b.addEventListener('click', () => {
    if (!ready) return;
    pushUndo();
    st.cells = PRESETS[b.dataset.preset].join('').split('');
    cells.forEach((_, i) => drawCell(i));
    update(); save();
  }));

  // controls
  const rain = $('#rain');
  rain.value = st.P;
  rain.addEventListener('input', () => { st.P = +rain.value; update(); save(); });
  const ondoy = $('#ondoy');
  if (ondoy) ondoy.addEventListener('click', () => { st.P = 450; rain.value = 450; update(); save(); });
  $('#soils').innerHTML = SOILS.map(([k, n]) => `<label><input type="radio" name="soil" value="${k}" ${k === st.soil ? 'checked' : ''}>${n}</label>`).join('');
  $$('#soils input').forEach((r) => r.addEventListener('change', () => { st.soil = r.value; update(); save(); }));
  const storMsg = $('#storMsg');
  ['G', 'V', 'B'].forEach((k) => {
    const inp = $('#s' + k);
    const name = inp.dataset.name, max = +inp.max;
    inp.value = st.s[k];
    inp.addEventListener('input', () => {
      const raw = inp.value.trim(), v = parseFloat(raw);
      if (raw === '' || !Number.isFinite(v) || v < 0) {
        inp.setAttribute('aria-invalid', 'true');
        storMsg.textContent = `${name}: enter a number from 0 to ${max} mm. The lab is still using ${st.s[k]} mm.`;
        return;
      }
      inp.removeAttribute('aria-invalid');
      st.s[k] = Math.min(v, max);
      storMsg.textContent = v > max ? `${name}: the most this lab allows is ${max} mm, so it is using ${max} mm.` : '';
      update(); save();
    });
    inp.addEventListener('change', () => {
      const shownVal = parseFloat(inp.value);
      if (shownVal !== st.s[k]) {
        inp.value = st.s[k];
        inp.removeAttribute('aria-invalid');
        storMsg.textContent = `${name} is set back to ${st.s[k]} mm, the value the lab is using.`;
      }
    });
  });
  $('#storReset').addEventListener('click', () => {
    st.s = { ...DEF };
    ['G', 'V', 'B'].forEach((k) => { const inp = $('#s' + k); inp.value = st.s[k]; inp.removeAttribute('aria-invalid'); });
    storMsg.textContent = 'Storage values are back to their starting numbers.';
    update(); save();
  });

  const scs = (P, CN) => {
    const S = 25400 / CN - 254, Ia = 0.2 * S;
    return P > Ia ? ((P - Ia) ** 2) / (P - Ia + S) : 0;
  };
  const fmt = (v) => v >= 100 ? Math.round(v).toLocaleString('en-US') : v.toFixed(1);

  function update() {
    const P = st.P, soil = st.soil, s = st.s, slow = !!SLOW[soil];
    let wet = 0, soak = 0, nbs = 0, ud = 0, inflow = 0, nRG = 0, hard = 0, green = 0;
    for (const k of st.cells) {
      if (k === 'B') { nRG++; inflow += P; green++; continue; }
      if (k === 'R' || k === 'P') { const q = scs(P, 98); wet += P - q; inflow += q; hard++; continue; }
      if (k === 'L' || k === 'T') { const q = scs(P, COV[k].cn[soil]); soak += P - q; inflow += q; continue; }
      const h = Math.min(P, s[k]); inflow += P - h; green++;
      if (k === 'V' && slow) { ud += UD * h; nbs += (1 - UD) * h; } else nbs += h;
    }
    const caught = Math.min(inflow, nRG * s.B);
    if (slow) { ud += UD * caught; nbs += (1 - UD) * caught; } else nbs += caught;
    const leave = inflow - caught + ud;
    const tot = P * N;
    const m3 = (mmCells) => mmCells * CELL / 1000;
    const pct = (v) => tot > 0 ? (100 * v) / tot : 0;
    $('#rainOut').textContent = P + ' mm';
    $('#rPct').textContent = Math.round(pct(leave)) + '%';
    $('#rVol').textContent = `${fmt(m3(leave))} cubic meters of the ${fmt(m3(tot))} that fell on the block` + (ud > 0 ? `, including ${fmt(m3(ud))} that drains out through the underdrains of the rain gardens and permeable pavement.` : '.');
    const rows = [
      ['Leaves through the drain', leave, 'r-leave'],
      ['Held or soaked away by green roofs, permeable pavement, and rain gardens', nbs, 'r-nbs'],
      ['Soaked into lawns and trees', soak, 'r-nat'],
      ['Held on roofs and pavement as wet surfaces and puddles', wet, 'r-wet']
    ];
    $('#rbars').innerHTML = rows.map(([l, v, c]) => `<div class="rrow"><span class="rl">${l}</span><span class="rv">${Math.round(pct(v))}%, ${fmt(m3(v))} m³</span><div class="rtrack"><div class="rfill ${c}" style="width:${pct(v).toFixed(1)}%"></div></div></div>`).join('');
    const wood = (100 * scs(P, COV.T.cn[soil])) / P;
    const beats = green > 0 && pct(leave) < wood - 0.5;
    $('#rRef').textContent = `For comparison, if this block were woodland on the same soil, about ${Math.round(wood)}% of a ${P} mm storm would run off.`
      + (beats ? ' This block now beats woodland, which real retrofits rarely do. The lab assumes every square drains to a rain garden, every feature starts the storm empty, and nothing has clogged.' : '');
    $('#liveP').innerHTML = `<b>${Math.round(pct(leave))}%</b> of the rain leaves through the drain.`;
    $('#customNote').hidden = s.G === DEF.G && s.V === DEF.V && s.B === DEF.B;
    lastPct = pct(leave);
    chalUpdate(lastPct);
    $('#mix').textContent = `Roofs and paving cover ${Math.round((100 * hard) / N)}% of the block; nature-based features cover ${Math.round((100 * green) / N)}%.` + (nRG === 0 && green > 0 ? ' Add a rain garden to catch runoff from the other squares.' : '') + (slow && green > 0 ? ' On this soil the rain gardens and permeable pavement have underdrains.' : '');
  }
  const gate = () => {
    $('#liveRun').hidden = !ready;
    $('#mix').hidden = !ready;
    $('#gateNote').hidden = ready;
    $('.lab').classList.toggle('locked', !ready);
    $('#grid').setAttribute('aria-disabled', String(!ready));
    document.querySelectorAll('[data-preset]').forEach((b) => { b.disabled = !ready; });
  };
  // scenario helper used by the prediction and the challenge
  const setScenario = (preset, P, soil, resetStorage) => {
    st.cells = PRESETS[preset].join('').split('');
    st.P = P; rain.value = P;
    st.soil = soil;
    $$('#soils input').forEach((r) => (r.checked = r.value === soil));
    if (resetStorage) { st.s = { ...DEF }; ['G', 'V', 'B'].forEach((k) => ($('#s' + k).value = st.s[k])); }
    cells.forEach((_, i) => drawCell(i));
    update(); save();
  };

  // prediction
  let lastPct = 0;
  const PKEY = 'wtrg-guess-v1';
  const showResults = () => { $('#res').hidden = false; $('#resHold').hidden = true; };
  const gIn = $('#guess');
  gIn.addEventListener('input', () => { $('#guessOut').textContent = gIn.value + '%'; });
  const said = (g) => {
    $('#pAsk').hidden = true;
    $('#pSay').hidden = false;
    const el = $('#pText');
    if (!g || g.skip) { el.textContent = 'Prediction skipped. Paint some squares and watch the result change.'; return; }
    const d = g.a - g.g;
    const why = Math.abs(d) <= 10 ? 'That is close.'
      : d > 0 ? 'More runs off than many first guesses. Roofs and pavement have a curve number of 98, so in a 50 mm storm they hold back only about the first 6 mm, and the rest runs off.'
      : 'A little less runs off than you guessed. Roofs and pavement still hold back about the first 6 mm, and the two planted squares soak up most of their rain.';
    el.textContent = `You guessed ${g.g}%. The model says ${g.a}% for the downtown block in a 50 mm storm. ${why} Now paint some squares and watch it drop.`;
  };
  $('#lockGuess').addEventListener('click', () => {
    pushUndo();
    setScenario('downtown', 50, 'B', false);
    const g = { g: +gIn.value, a: Math.round(lastPct) };
    store.set(PKEY, g);
    said(g); showResults(); ready = true; gate();
  });
  $('#skipGuess').addEventListener('click', () => { store.set(PKEY, { skip: true }); said(null); showResults(); ready = true; gate(); });

  // challenge
  const BKEY = 'wtrg-best-v1';
  let ch = null;
  let best = store.get(BKEY);
  function chalUpdate(p) {
    $('#liveCh').textContent = '';
    if (!ch) return;
    const el = $('#chStat');
    const n = st.cells.reduce((a, k, i) => a + (k !== ch.base[i] ? 1 : 0), 0);
    const fair = st.P === 100 && st.soil === 'B' && st.s.G === DEF.G && st.s.V === DEF.V && st.s.B === DEF.B;
    el.classList.remove('win');
    $('#chCopy').hidden = true;
    if (!fair) { el.textContent = 'Paused: set the rain back to 100 mm, the soil to loamy, and the storage values to 15, 100, and 300 mm.'; $('#liveCh').textContent = 'Challenge paused.'; return; }
    const shown = (Math.round(p * 10) / 10).toFixed(1);
    if (p < 20) {
      if (best === null || n < best) { best = n; store.set(BKEY, best); }
      el.classList.add('win');
      const rgShare = Math.round((100 * st.cells.filter((k) => k === 'B').length) / N);
      el.innerHTML = `Done: ${shown}% runoff with ${n} squares changed. Your best is ${best}. The fewest we have found is 12.`
        + (rgShare > 10 ? cites(` Rain gardens now cover ${rgShare}% of the block, while a rain garden usually covers about 5 to 10 percent of the paved area that drains to it [[epa2021a]]. That many would need ideal soil and grading, so try reaching the goal with a mix of features.`) : '');
      ch.result = `Where the rain goes challenge: I brought a downtown block under 20% runoff in a 100 mm storm (${shown}%) by changing ${n} squares.`;
      $('#chCopy').hidden = false;
      $('#liveCh').textContent = `Challenge done with ${n} squares changed.`;
    } else {
      el.textContent = `Squares changed: ${n}. Runoff: ${shown}%. Goal: under 20%.`;
      $('#liveCh').textContent = `Challenge: ${n} squares changed, goal under 20%.`;
    }
  }
  $('#chStart').addEventListener('click', () => {
    pushUndo();
    showResults();
    ready = true; gate();
    ch = { base: PRESETS.downtown.join('').split('') };
    setScenario('downtown', 100, 'B', true);
    $('#chStart').textContent = 'Restart the challenge';
  });
  $('#chCopy').addEventListener('click', () => {
    if (!ch || !ch.result) return;
    copyText(ch.result, () => { $('#chStat').textContent += ' Copied.'; }, () => { $('#chStat').textContent = ch.result + ' (Select this text to copy it.)'; });
  });
  $('#predictAgain').addEventListener('click', () => {
    try { localStorage.removeItem(PKEY); } catch (e) { /* storage unavailable */ }
    $('#pSay').hidden = true;
    $('#pAsk').hidden = false;
    $('#res').hidden = true;
    $('#resHold').hidden = false;
    ready = false; gate();
    gIn.focus();
  });
  const g0 = store.get(PKEY);
  if (g0 && typeof g0.g === 'number') { gIn.value = g0.g; $('#guessOut').textContent = g0.g + '%'; }
  if (g0) { said(g0); showResults(); }

  cells.forEach((_, i) => drawCell(i));
  update();
  gate();
  $$('[data-fresh]').forEach((b) => b.addEventListener('click', startFresh));
}

/* ---------- fit finder ---------- */
{
  const conds = [
    ['flood', 'Streets or yards flood in heavy rain'],
    ['dirty', 'Runoff carries oil, silt, or litter'],
    ['space', 'Little free ground space'],
    ['clay', 'Clay soil that drains slowly'],
    ['gw', 'Groundwater close to the surface'],
    ['slope', 'Steep slope'],
    ['cont', 'Contaminated soil or a hot spot'],
    ['land', 'Open land is available']
  ];
  const R = {
    'Rain garden': { flood: [1, 'Cuts local flooding in frequent storms, but may not control flooding in extreme storms.'], dirty: [1, 'Its soil mix filters runoff, but heavy sediment clogs it; add a grass strip or forebay first.'], space: [1, 'Needs about 5 to 10 percent of the paved area that drains to it.'], clay: [1, 'Add an underdrain so it drains between storms.'], gw: [1, 'Keep its base at least 0.6 m above the seasonal high water table, or line it.'], slope: [1, 'Gentle slopes of about 5 percent suit it best.'], cont: [1, 'Line it so polluted water cannot reach the groundwater.'], land: [2, 'Several small cells can sit near each source of runoff.'] },
    'Bioswale': { flood: [1, 'Carries water more than it stores it, and large storms pass through.'], dirty: [2, 'Plants slow the flow so sediment settles out.'], space: [1, 'Needs a long strip beside a road or parking lot.'], clay: [1, 'A dry swale replaces the clay with a sandy soil bed and an underdrain.'], gw: [1, 'Keep the bottom at least 0.6 m above the water table.'], slope: [1, 'Works best at 1 to 2 percent; add check dams on steeper ground.'], cont: [0, 'Should not take hot spot runoff, since it soaks water into the ground.'], land: [2, 'Easy to fit along site edges.'] },
    'Green roof': { flood: [1, 'Holds the start of a storm; once soaked, big storms pass through.'], dirty: [1, 'Treats only the rain that falls on it, and fertilized roofs can release nutrients.'], space: [2, 'Uses roof space, so it needs no ground.'], clay: [-1, 'The soil below does not affect a roof.'], gw: [-1, 'Groundwater does not affect a roof.'], slope: [-1, 'Ground slope does not affect it, though roof pitch does.'], cont: [-1, 'It never touches the ground.'], land: [-1, 'Open land does not change how a green roof works, though options at ground level may cost less.'] },
    'Permeable pavement': { flood: [1, 'The stone base stores frequent storms; large storms overflow to the drain.'], dirty: [0, 'Sediment clogs it; keep muddy runoff away and vacuum sweep it.'], space: [2, 'Replaces paving the site needs anyway.'], clay: [1, 'Use a deeper stone base with an underdrain.'], gw: [1, 'Water in the base needs somewhere to go; an underdrain can carry it away.'], slope: [1, 'Above 2 percent, terrace the base or add lined trenches across the slope.'], cont: [0, 'Avoid sites where hazardous materials are handled; line the base over contaminated soil.'], land: [-1, 'Open land does not change how it works; it is most useful where paving is needed anyway.'] },
    'Constructed wetland': { flood: [2, 'Can store flood water above its permanent pool.'], dirty: [2, 'Settling and biological uptake remove pollutants over days.'], space: [0, 'Takes about 3 to 5 percent of the land that drains to it.'], clay: [2, 'Clay helps hold the permanent pool; fast-draining soils need a liner.'], gw: [2, 'Shallow groundwater helps keep it wet in dry spells.'], slope: [1, 'Needs gentle local slopes; a series of step pools can work on steeper ground.'], cont: [1, 'Can take hot spot runoff if kept well separated from groundwater.'], land: [2, 'Best where a large open area lies downstream.'] },
    'Street trees and tree pits': { flood: [1, 'Canopies catch the first rain, and tree pits store some runoff.'], dirty: [1, 'Runoff a pit absorbs never reaches the drain, though direct pollutant data are scarce.'], space: [2, 'Fits in sidewalks, with soil under the paving.'], clay: [1, 'On heavy clay, a pit must be larger relative to the paved area it drains.'], gw: [1, 'Slow-draining ground limits how much a pit can soak away.'], slope: [2, 'Works on most streets.'], cont: [1, 'Use lined pits filled with clean soil.'], land: [2, 'Plant in groups; the citywide effect grows with tree cover.'] }
  };
  const on = new Set();
  $('#conds').innerHTML = conds.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="false">${l}</button>`).join('');
  const label = ['Poor fit', 'Works with design changes', 'Strong fit'];
  const render = () => {
    if (!on.size) { fitSummary = ''; $('#fits').innerHTML = '<p class="empty">Pick at least one condition above to rank the six options.</p>'; return; }
    const ks = [...on];
    const list = Object.entries(R).map(([n, r]) => {
      const vs = ks.map((k) => r[k]);
      const rel = vs.filter((v) => v[0] >= 0); // conditions that do not affect an option do not count
      const min = rel.length ? Math.min(...rel.map((v) => v[0])) : -1;
      const sum = rel.reduce((a, v) => a + v[0], 0);
      return { n, vs, min, sum };
    }).sort((a, b) => (a.min < 0) - (b.min < 0) || b.min - a.min || b.sum - a.sum);
    const top = list[0];
    const first = (x) => x.min >= 1 && x.min === top.min && x.sum === top.sum;
    fitSummary = 'Site conditions: ' + ks.map((k) => conds.find((c) => c[0] === k)[1].toLowerCase()).join('; ') + '.\n'
      + list.filter((x) => x.min >= 0).slice(0, 3).map((x) => `${x.n} (${label[x.min].toLowerCase()}): ${x.vs.filter((v) => v[0] >= 0).map((v) => v[1]).join(' ')}`).join('\n');
    $('#fits').innerHTML = `<p class="fitorder">Options are ranked by their weakest rating, then by the sum of their ratings. Options with the same verdict can still differ, so read the reasons.</p>` + list.map((x) => `<div class="fit${first(x) ? ' first' : ''}"><div><h3>${x.n}</h3>${first(x) ? '<span class="tryfirst">Try first</span>' : ''}<span class="verdict ${x.min < 0 ? 'vn' : 'v' + x.min}">${x.min < 0 ? 'Not affected by these conditions' : label[x.min]}</span></div><ul>${x.vs.map((v, i) => `<li${v[0] < 0 ? ' class="na"' : ''}><b>${conds.find((c) => c[0] === ks[i])[1]}:</b> ${v[0] < 0 ? 'Not affected. ' : ''}${v[1]}</li>`).join('')}</ul></div>`).join('');
  };
  const opposite = { space: 'land', land: 'space' };
  $$('#conds button').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.k;
    $('#fitNote').textContent = '';
    if (on.has(k)) on.delete(k);
    else {
      on.add(k);
      const o = opposite[k];
      if (o && on.has(o)) {
        on.delete(o);
        $(`#conds button[data-k="${o}"]`).setAttribute('aria-pressed', 'false');
        $('#fitNote').textContent = '"Little free ground space" and "Open land is available" contradict each other, so only one can be on.';
      }
    }
    b.setAttribute('aria-pressed', String(on.has(k)));
    render();
  }));
  render();
}

/* ---------- quick checks ---------- */
{
  const MC = {
    q1: { s: 'Runoff from a mostly paved block', q: 'On a block where roofs and pavement cover most of the ground, about how much of the rain runs off?', a: ['About 10 percent', 'About 30 percent', 'More than half'], c: 2, e: 'The EPA water-budget figure puts runoff at about 55 percent when hard surfaces cover 75 to 100 percent of the ground, against 10 percent on natural ground [[epa2003]].' },
    q3: { s: 'Rain garden on slow clay', q: 'A rain garden is planned on clay soil that drains slowly. What should the design add?', a: ['A deeper ponding area, so it holds more water', 'An underdrain pipe', 'A thicker layer of mulch'], c: 1, e: 'An underdrain lets the garden empty between storms [[epa2021a]]. A deeper pond on slow clay would stay wet longer, while designs aim to drain within about 24 to 48 hours [[epa2021a]].' },
    q4: { s: 'Option with no free ground', q: 'Which option still works on a site with no free ground space at all?', a: ['Constructed wetland', 'Green roof', 'Bioswale'], c: 1, e: 'A green roof uses roof space and consumes no additional land [[epa2021c]]. Wetlands and swales both need land at ground level.' },
    q5: { s: 'Permeable pavement near a muddy site', q: 'Permeable pavement is planned next to a muddy construction site. What is the main risk?', a: ['Fine silt clogs the surface', 'Runoff from the site is too acidic for concrete', 'The stone base fills with groundwater'], c: 0, e: 'Pavements built near disturbed soil infiltrated far more slowly than those on stable sites [[bean2007]]. Divert runoff from disturbed ground until it is stabilized, and sweep the surface [[epa2021d]].' },
    q6: { s: 'Meaning of a curve number of 98', q: 'In the block lab, what does a curve number of 98 describe?', a: ['A surface where almost all rain runs off', 'Soil that soaks up 98 percent of the rain', 'A surface that holds the first 98 mm of rain'], c: 0, e: 'Curve numbers run up to 100. Roofs and pavement get 98, so all but the first few millimeters of a storm run off [[tr55]].' },
    q9: { s: 'Runoff from a lawn square', q: 'Using the worked example’s steps, how much runoff does a lawn square on loamy soil (CN 61) give in a 50 mm storm?', a: ['About 2 mm', 'About 18 mm', 'About 44 mm'], c: 0, e: 'S = 25400/61 − 254 = 162.4 mm and I<sub>a</sub> = 32.5 mm, so Q = (50 − 32.5)² / (50 − 32.5 + 162.4) = 1.7 mm. The answer 18 mm forgets the second step, and 44 mm is a paved square [[tr55]].' },
    q7: { s: 'Why a rain garden removed 98 percent of its zinc', q: 'One rain garden removed 98 percent of the zinc that reached it over a year. What mostly explains such a high number?', a: ['The soil mix bound the zinc permanently', 'Much less water flowed out than flowed in', 'Plants took up the zinc in their leaves'], c: 1, e: 'The study traced its high mass removals mainly to a large drop in outflow volume [[hunt2006]]. Across many watersheds, lower pollutant loads also came mainly from less runoff [[jefferson2017]].' },
    q8: { s: 'Storm a green roof handles worst', q: 'In which storm does a green roof hold the smallest share of the rain?', a: ['A short shower after a dry week', 'A storm larger than the 1-year event', 'Several small showers spread over a week'], c: 1, e: 'Once the medium is soaked, the rest runs off. In Sheffield, median retention fell to 10 percent for storms larger than the 1-year event [[stovin2013]].' }
  };
  const SA = {
    s1: { q: 'In one or two sentences, explain why a flood peak arrives sooner after an area is paved.', m: 'Paving, gutters, and pipes remove the delay that soil, plants, and rough ground used to add. Water runs over smooth surfaces into pipes and reaches the stream in minutes instead of hours.', l: ['Faster travel over smooth surfaces and through pipes', 'Less water held back by soil and plants', 'The same rain delivered in less time'] },
    s2: { q: 'The green retrofit block catches all of a 50 mm storm but not all of a 150 mm storm. Explain why.', m: 'Each green feature holds a fixed depth of water. In a 50 mm storm the permeable pavement holds all of its rain, the green roofs fill and overflow, and the rain gardens have room for the overflow from everything else. In a 150 mm storm the rain gardens fill up too, and everything beyond their storage overflows to the drain.', l: ['Storage has a fixed capacity', 'A big storm fills it, and the rest overflows', 'The lab ignores drainage during the storm, so real features may do a little better'] }
  };
  const mc = (k) => { const x = MC[k]; return `<fieldset class="q"><legend>${cites(x.q)}</legend>${x.a.map((t, j) => `<label><input type="radio" name="${k}" value="${j}">${t}</label>`).join('')}<p class="fb" id="fb-${k}" aria-live="polite"></p></fieldset>`; };
  const sa = (k) => { const x = SA[k]; return `<div class="sa"><label class="ql" for="sa-${k}">${x.q}</label><textarea id="sa-${k}" data-k="${k}"></textarea><button type="button" class="btn quiet" data-model="${k}" aria-expanded="false" aria-controls="m-${k}">Compare with a model answer</button><div class="model" id="m-${k}" hidden><p><b>Model answer.</b> ${x.m}</p><p>A strong answer mentions:</p><ul>${x.l.map((t) => `<li>${t}</li>`).join('')}</ul></div></div>`; };
  $$('.qc[data-items]').forEach((box) => {
    box.insertAdjacentHTML('beforeend', box.dataset.items.split(',').map((k) => (MC[k] ? mc(k) : sa(k))).join(''));
  });
  const total = Object.keys(MC).length;
  const QKEY = 'wtrg-quiz-v1', FKEY = 'wtrg-quiz-first-v1';
  const picks = store.get(QKEY) || {};
  const firstTry = store.get(FKEY) || {};
  const got = {};
  // each quick-check box shows how many of its questions are answered
  $$('.qc[data-items]').forEach((box) => box.querySelector('h3').insertAdjacentHTML('beforeend', ' <span class="qcount"></span>'));
  const counts = () => $$('.qc[data-items]').forEach((box) => {
    const ks = box.dataset.items.split(',').filter((k) => MC[k]);
    if (ks.length) box.querySelector('.qcount').textContent = `(${ks.filter((k) => k in got).length} of ${ks.length} answered)`;
  });
  const score = () => {
    const n = Object.keys(got).length, right = Object.values(got).filter(Boolean).length;
    let msg;
    if (n === 0) msg = `Quick checks on this page: ${total} questions, none answered yet.`;
    else if (n < total) msg = `Quick checks: ${right} of the ${n} you answered ${right === 1 ? 'is' : 'are'} correct, with ${total - n} still to go.`;
    else msg = `Quick checks: all ${total} answered, ${right} correct.` + (right === total ? '' : ' Change any answer to try again.');
    $('#score').textContent = msg;
    counts();
  };
  $('#qcCopy').addEventListener('click', () => {
    const keys = Object.keys(MC);
    const right = keys.filter((k) => got[k]).length;
    const lines = keys.map((k, i) => `${i + 1}. ${MC[k].s}: ${!(k in got) ? 'not answered' : (got[k] ? 'correct' : 'not yet correct') + (k in firstTry ? (firstTry[k] ? ', right on the first try' : ', missed on the first try') : '')}`);
    const out = `Where the rain goes quick checks, ${new Date().toLocaleString()}\n${right} of ${keys.length} correct, ${Object.keys(got).length} answered.\n` + lines.join('\n');
    copyText(out, () => { $('#apMsg').textContent = 'Quick-check results copied.'; }, () => { $('#apMsg').textContent = 'Copying is blocked here.'; });
  });
  const answer = (k, v) => {
    const ok = v === MC[k].c;
    got[k] = ok;
    const fb = $('#fb-' + k);
    fb.className = 'fb ' + (ok ? 'ok' : 'no');
    fb.innerHTML = `<b>${ok ? 'Correct.' : 'Not quite.'}</b> ${cites(MC[k].e)}`;
  };
  document.addEventListener('change', (e) => {
    const k = e.target.name;
    if (!MC[k]) return;
    picks[k] = +e.target.value;
    store.set(QKEY, picks);
    if (!(k in firstTry)) { firstTry[k] = +e.target.value === MC[k].c; store.set(FKEY, firstTry); }
    answer(k, +e.target.value);
    score();
  });
  Object.entries(picks).forEach(([k, v]) => {
    if (!MC[k] || !Number.isInteger(v) || v < 0 || v >= MC[k].a.length) return;
    const r = $(`input[name="${k}"][value="${v}"]`);
    if (r) { r.checked = true; answer(k, v); }
  });
  $$('[data-model]').forEach((b) => b.addEventListener('click', () => {
    const box = $('#m-' + b.dataset.model);
    box.hidden = !box.hidden;
    b.setAttribute('aria-expanded', String(!box.hidden));
    b.textContent = box.hidden ? 'Compare with a model answer' : 'Hide the model answer';
  }));
  score();
}

/* ---------- saved writing + apply ---------- */
{
  const TKEY = 'wtrg-text-v1';
  const texts = store.get(TKEY) || {};
  $$('textarea[data-k]').forEach((t) => {
    if (typeof texts[t.dataset.k] === 'string') t.value = texts[t.dataset.k];
    t.addEventListener('input', () => { texts[t.dataset.k] = t.value; store.set(TKEY, texts); });
  });
  $('#apCopy').addEventListener('click', () => {
    const out = ['ap1', 'ap2', 'ap3'].map((id) => `${$('label[for=' + id + ']').textContent}\n${$('#' + id).value.trim() || '(no answer yet)'}`).join('\n\n')
      + (fitSummary ? `\n\nFit finder\n${fitSummary}` : '');
    copyText(out, () => { $('#apMsg').textContent = 'Copied. Paste it into your notes or assignment.'; }, () => { $('#apMsg').textContent = 'Copying is blocked here. Select the text in each box and copy it.'; });
  });
}

if (hasST) ScrollTrigger.refresh();
if (hasST && document.fonts) document.fonts.ready.then(() => ScrollTrigger.refresh());
window.addEventListener('load', () => {
  const id = decodeURIComponent(location.hash.slice(1));
  if (id === 'sources' || id.startsWith('ref-')) { const d = $('#srcList'); if (d) d.open = true; }
  const el = id && document.getElementById(id);
  if (el) setTimeout(() => jumpTo(el, false), 60);
});
}
