/* Troupe: animated SVG theater-crew characters.
 * No dependencies. Pair with troupe.css. See README.md for the full contract.
 */
var RIG = __RIG__;

var PALETTE = ['#994242', '#D2A478', '#57A15E', '#D9D9D9', '#D2C878', '#78C6D2', '#7886D2', '#C978D2'];
var INK = '#1d1416';
var ACTIVITIES = {
  walk: 'Walk', carry: 'Carry a plank', idle: 'Idle', wave: 'Wave', hop: 'Hop', rehearse: 'Rehearse',
  climb: 'Climb', raise: 'Hands up', squat: 'Squat', sit: 'Sit', write: 'Write'
};
var PROPS = {
  sit: { director: "Director's chair", stool: 'Stool', folding: 'Rehearsal chair' },
  write: { pencil: 'Pencil', pen: 'Pen', marker: 'Marker' }
};
var TRAVEL = ['walk', 'carry'];
var IN_PLACE = ['idle', 'wave', 'hop', 'rehearse', 'climb', 'raise', 'squat', 'sit', 'write'];

function n(v) { return (+v).toFixed(1); }
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
function rnd(a, b) { return a + Math.random() * (b - a); }
function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function byId(id) { for (var i = 0; i < RIG.length; i++) if (RIG[i].id === id) return RIG[i]; throw new Error('Troupe: unknown character "' + id + '"'); }

/* ---------- props (drawn in figure coordinates) ---------- */
function beam(d, col, w) {
  w = w || 5;
  return '<path d="' + d + '" fill="none" stroke="' + INK + '" stroke-width="' + (w + 4) + '" stroke-linecap="round" stroke-linejoin="round"/>' +
         '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"/>';
}
function ladder(x) {
  var l = x - 24, r = x + 24, s = '<g class="tr-ladder">';
  for (var y = 238, i = 0; y > -40; y -= 30, i++) s += beam('M' + n(l + 1) + ' ' + y + 'Q' + n(x) + ' ' + (y + (i % 2 ? 3 : -2)) + ' ' + n(r - 1) + ' ' + (y - 1), '#D2A478', 4);
  return s + beam('M' + n(l) + ' 256C' + n(l + 3) + ' 160 ' + n(l - 3) + ' 60 ' + n(l + 2) + ' -44', '#D2A478', 6) +
             beam('M' + n(r) + ' 256C' + n(r - 3) + ' 150 ' + n(r + 3) + ' 50 ' + n(r - 1) + ' -44', '#D2A478', 6) + '</g>';
}
function chair(kind, x, sy, f) {
  var b = x - f * 36, fr = x + f * 34, G = 252, lo = Math.min(b, fr), wd = Math.abs(fr - b);
  if (kind === 'stool') return beam('M' + n(x - 20) + ' ' + n(sy + 8) + 'L' + n(x - 28) + ' ' + G, '#D2A478') + beam('M' + n(x + 20) + ' ' + n(sy + 8) + 'L' + n(x + 28) + ' ' + G, '#D2A478') +
    beam('M' + n(x - 24) + ' ' + n(sy + (G - sy) * .62) + 'Q' + n(x) + ' ' + n(sy + (G - sy) * .62 + 4) + ' ' + n(x + 24) + ' ' + n(sy + (G - sy) * .62), '#D2A478', 3.5) +
    '<ellipse cx="' + n(x) + '" cy="' + n(sy + 4) + '" rx="38" ry="9" fill="#D2C878" stroke="' + INK + '" stroke-width="3"/>';
  if (kind === 'director') return beam('M' + n(b) + ' ' + G + 'L' + n(fr) + ' ' + n(sy + 6), '#D2A478') + beam('M' + n(fr) + ' ' + G + 'L' + n(b) + ' ' + n(sy + 6), '#D2A478') +
    beam('M' + n(b) + ' ' + n(sy + 6) + 'L' + n(b - f * 6) + ' ' + n(sy - 80), '#D2A478') + beam('M' + n(b - f * 3) + ' ' + n(sy - 28) + 'L' + n(fr + f * 4) + ' ' + n(sy - 25), '#D2A478', 4) +
    '<rect x="' + n(lo - 4) + '" y="' + n(sy) + '" width="' + n(wd + 8) + '" height="8" rx="3" fill="#994242" stroke="' + INK + '" stroke-width="3"/>' +
    '<rect x="' + n(b - f * 5 - 7) + '" y="' + n(sy - 78) + '" width="14" height="36" rx="4" fill="#994242" stroke="' + INK + '" stroke-width="3"/>';
  return beam('M' + n(b) + ' ' + G + 'C' + n(b) + ' ' + n(sy + 20) + ' ' + n(b - f * 2) + ' ' + n(sy - 30) + ' ' + n(b - f * 8) + ' ' + n(sy - 82), '#D9D9D9') +
    beam('M' + n(fr) + ' ' + G + 'L' + n(fr - f * 2) + ' ' + n(sy + 6), '#D9D9D9') + beam('M' + n(b + f * 2) + ' ' + (G - 26) + 'L' + n(fr - f) + ' ' + (G - 26), '#D9D9D9', 3.5) +
    beam('M' + n(b - f * 4) + ' ' + n(sy - 44) + 'L' + n(b - f * 7) + ' ' + n(sy - 74), '#7886D2', 10) +
    '<rect x="' + n(lo - 5) + '" y="' + n(sy) + '" width="' + n(wd + 10) + '" height="9" rx="4" fill="#7886D2" stroke="' + INK + '" stroke-width="3"/>';
}
var PENS = {
  pencil: '<rect x="-9" y="-3" width="6" height="6" rx="2" fill="#C978D2" stroke="' + INK + '" stroke-width="2"/><rect x="-3" y="-3" width="3" height="6" fill="#D9D9D9" stroke="' + INK + '" stroke-width="2"/><rect x="0" y="-3" width="22" height="6" fill="#D2C878" stroke="' + INK + '" stroke-width="2"/><path d="M22 -3L30 0L22 3Z" fill="#D2A478" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/><path d="M27 -1.2L30 0L27 1.2Z" fill="' + INK + '"/>',
  pen: '<rect x="-8" y="-2.5" width="30" height="5" rx="2.5" fill="#7886D2" stroke="' + INK + '" stroke-width="2"/><path d="M-4 -2.5V-5.5H9" fill="none" stroke="' + INK + '" stroke-width="2" stroke-linecap="round"/><path d="M22 -2.5L29 0L22 2.5Z" fill="#D9D9D9" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/>',
  marker: '<rect x="-9" y="-4.5" width="9" height="9" rx="3" fill="#994242" stroke="' + INK + '" stroke-width="2"/><rect x="0" y="-4.5" width="19" height="9" rx="2" fill="#D9D9D9" stroke="' + INK + '" stroke-width="2"/><path d="M6 -4.5V4.5" stroke="#994242" stroke-width="3"/><path d="M19 -3.5H24L28 -1V1.5L24 3.5H19Z" fill="#994242" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/>'
};
function board(X, Y, f) {
  return '<g transform="translate(' + n(X) + ' ' + n(Y) + ') rotate(' + (f * -10) + ')"><rect x="-17" y="-22" width="34" height="44" rx="4" fill="#D2A478" stroke="' + INK + '" stroke-width="3"/><rect x="-13" y="-16" width="26" height="34" fill="#D9D9D9" stroke="' + INK + '" stroke-width="1.5"/><rect x="-7" y="-25" width="14" height="7" rx="2" fill="' + INK + '"/><path class="tr-scrawl" d="M-9 -9h16M-9 -2h18M-9 5h12M-9 12h15" stroke="' + INK + '" stroke-opacity=".55" stroke-width="2" stroke-linecap="round"/></g>';
}
function plank(c) {
  var x = c.crown[0], y = c.crown[1];
  return '<rect x="' + n(x - 58) + '" y="' + n(y - 11) + '" width="116" height="10" rx="2" fill="#D2A478" stroke="' + INK + '" stroke-width="3"/><path d="M' + n(x - 40) + ' ' + n(y - 6) + 'h22M' + n(x + 14) + ' ' + n(y - 6) + 'h26" stroke="' + INK + '" stroke-opacity=".45" stroke-width="2"/>';
}

/* ---------- shared clip paths (one hidden <svg> per document) ---------- */
function defsMarkup() {
  var big = 4000;
  return RIG.map(function (c) {
    function r(id, x, y, w, h) { return '<clipPath id="tr-' + c.id + '-' + id + '"><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"/></clipPath>'; }
    return r('head', -big, -big, 2 * big, big + c.neck + 3) + r('body', -big, c.neck - 3, 2 * big, c.hip - c.neck + 6) +
           r('legL', -big, c.hip - 3, big + c.split, big) + r('legR', c.split, c.hip - 3, big, big);
  }).join('');
}
function ensureDefs(doc) {
  doc = doc || document;
  if (doc.getElementById('tr-defs')) return;
  var s = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('id', 'tr-defs'); s.setAttribute('width', '0'); s.setAttribute('height', '0');
  s.setAttribute('aria-hidden', 'true'); s.style.position = 'absolute';
  s.innerHTML = '<defs>' + defsMarkup() + '</defs>';
  doc.body.appendChild(s);
}

/* ---------- one figure as an SVG string ---------- */
function figure(id, o) {
  o = o || {};
  var c = typeof id === 'string' ? byId(id) : id;
  var act = o.activity || 'idle', prop = o.prop || '', color = o.color || c.color;
  if (!ACTIVITIES[act]) throw new Error('Troupe: unknown activity "' + act + '"');
  if (PROPS[act] && !PROPS[act][prop]) prop = Object.keys(PROPS[act])[0];
  var fc = c.facing, legH = 250 - c.hip, sq = n(legH * .38), st = n(legH * .4);
  var hc = [(c.hips[0][0] + c.hips[1][0]) / 2, c.hip];
  var behind = '', brd = '', pen = '';
  if (act === 'climb') behind = ladder(hc[0]);
  if (act === 'sit') behind = chair(prop, hc[0], c.hip + +st + 1, fc);
  if (act === 'write') {
    var aF = c.arms.filter(function (a) { return a.cls === 'armF'; })[0];
    var px = aF.pivot[0], py = aF.pivot[1], hx = aF.hand[0], hy = aF.hand[1], th = Math.atan2(hy - py, hx - px);
    var tx = hx + Math.cos(th) * 26 - px, ty = hy + Math.sin(th) * 26 - py, A = fc * -38 * Math.PI / 180;
    brd = board(px + tx * Math.cos(A) - ty * Math.sin(A) + fc * 8, py + tx * Math.sin(A) + ty * Math.cos(A) + 10, fc);
    pen = '<g transform="translate(' + n(hx) + ' ' + n(hy) + ') rotate(' + n(th * 180 / Math.PI) + ')">' + PENS[prop] + '</g>';
  }
  function G(cls, org, inner, extra) { return '<g class="' + cls + '" style="transform-origin:' + org[0] + 'px ' + org[1] + 'px' + (extra || '') + '">' + inner + '</g>'; }
  function line(d) { return '<path d="' + d + '" fill="none" stroke="var(--tr-ink)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'; }
  function art(p) {
    return '<g class="tr-k-' + p + '" clip-path="url(#tr-' + c.id + '-' + p + ')">' +
      c.fills.map(function (f) { return '<path class="tr-f" d="' + f.d + '" fill="var(--tr-body)" fill-rule="' + f.rule + '"/>'; }).join('') +
      c.outline.map(line).join('') + '</g>';
  }
  var arms = c.arms.map(function (a) {
    return G('tr-arm tr-' + a.cls, a.pivot, (a.fill ? '<path class="tr-f" d="' + a.fill + '" fill="var(--tr-body)"/>' : '') + a.lines.map(line).join('') + (a.cls === 'armF' ? pen : ''),
      a.pivot[0] < hc[0] ? '' : ';--tr-wd:-1');
  }).join('');
  var h = o.height ? 'height:' + o.height + 'px;' : '';
  var label = o.label || (c.name + ', ' + ACTIVITIES[act].toLowerCase());
  return '<svg class="tr-fig tr-a-' + act + '" viewBox="0 0 ' + c.w + ' 262" role="img" aria-label="' + label + '" data-troupe="' + c.id + '" ' +
    'style="' + h + '--tr-body:' + color + ';--tr-ink:' + c.ink + ';--tr-fc:' + fc + ';--tr-sq:' + sq + 'px;--tr-st:' + st + 'px' + (o.flip ? ';transform:scaleX(-1)' : '') + '">' +
    behind + G('tr-root', [c.w / 2, 250],
      G('tr-legs', [c.split, 250], G('tr-lap', hc, G('tr-legL', c.hips[0], art('legL')) + G('tr-legR', c.hips[1], art('legR')))) +
      G('tr-body', hc, art('body') + brd + arms + G('tr-head', c.headPivot, art('head') + (act === 'carry' ? G('tr-prop', c.crown, plank(c)) : '')))) +
    '</svg>';
}

/* ---------- random routes and stages ---------- */
function mount(opts) {
  opts = opts || {};
  var doc = opts.document || document, root = opts.root || doc;
  var cfg = {
    chance: opts.chance == null ? 1 : opts.chance,          // probability the troupe shows on this load
    walkers: opts.walkers == null ? 2 : opts.walkers,        // routes used at once (1 on narrow screens)
    actorsPerStage: opts.actorsPerStage == null ? 3 : opts.actorsPerStage,
    characters: opts.characters || RIG.map(function (c) { return c.id; }),
    travel: opts.travel || TRAVEL,
    inPlace: opts.inPlace || IN_PLACE,
    randomColors: opts.randomColors !== false,
    narrow: opts.narrow || 600,
    onCast: opts.onCast || null                              // callback(list of {where, id, activity, prop, direction})
  };
  ensureDefs(doc);
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { e.target.classList.toggle('tr-paused', !e.isIntersecting); });
  });
  var watched = [];

  function cast() {
    clear();
    if (Math.random() >= cfg.chance) return [];
    var log = [], pool = shuffle(cfg.characters);
    var lanes = shuffle([].slice.call(root.querySelectorAll('[data-troupe-lane]')));
    var max = (doc.defaultView.innerWidth < cfg.narrow) ? Math.min(1, cfg.walkers) : cfg.walkers;
    lanes.slice(0, max).forEach(function (lane) {
      var c = byId(pool.shift()); if (!c) return;
      var rtl = Math.random() < .5, act = pick(cfg.travel);
      var size = +(lane.getAttribute('data-troupe-size') || 80);
      var dur = rnd(16, 26), el = doc.createElement('div');
      el.className = 'tr-walker' + (rtl ? ' tr-rtl' : '');
      el.setAttribute('aria-hidden', 'true');
      el.style.cssText = '--tr-h:' + Math.round(size * c.scale * rnd(.94, 1.06)) + 'px;--tr-dur:' + dur.toFixed(1) + 's;--tr-delay:-' + rnd(0, dur).toFixed(1) + 's;--tr-rest:' + Math.round(rnd(15, 70)) + '%';
      el.innerHTML = figure(c, { activity: act, flip: rtl ? c.facing === 1 : c.facing === -1, color: cfg.randomColors ? pick(PALETTE) : c.color });
      lane.appendChild(el);
      log.push({ where: lane.getAttribute('data-troupe-lane'), id: c.id, activity: act, direction: rtl ? 'rtl' : 'ltr' });
    });
    [].slice.call(root.querySelectorAll('[data-troupe-stage]')).forEach(function (stage) {
      var k = Math.min(cfg.actorsPerStage, pool.length), size = +(stage.getAttribute('data-troupe-size') || 160);
      var acts = shuffle(cfg.inPlace.concat(cfg.inPlace)).slice(0, k);
      for (var i = 0; i < k; i++) {
        var c = byId(pool.shift()), act = acts[i], prop = PROPS[act] ? pick(Object.keys(PROPS[act])) : '';
        var el = doc.createElement('div');
        el.className = 'tr-actor'; el.setAttribute('aria-hidden', 'true');
        var slot = (i + .5) / k * 100;                       // even slots, nudged a little
        el.style.cssText = 'left:calc(' + (slot + rnd(-6, 6)).toFixed(1) + '% - ' + Math.round(size * .25) + 'px);--tr-h:' + Math.round(size * c.scale) + 'px';
        el.innerHTML = figure(c, { activity: act, prop: prop, flip: Math.random() < .4, color: cfg.randomColors ? pick(PALETTE) : c.color });
        stage.appendChild(el);
        log.push({ where: 'stage', id: c.id, activity: act, prop: prop || null });
      }
    });
    [].slice.call(root.querySelectorAll('[data-troupe-lane],[data-troupe-stage]')).forEach(function (el) {
      var target = el.hasAttribute('data-troupe-stage') ? el : el.parentElement;
      io.observe(target); watched.push(target);
    });
    if (cfg.onCast) cfg.onCast(log);
    return log;
  }
  function clear() {
    [].slice.call(root.querySelectorAll('.tr-walker,.tr-actor')).forEach(function (el) { el.remove(); });
    watched.forEach(function (el) { io.unobserve(el); el.classList.remove('tr-paused'); }); watched = [];
  }
  var first = cast();
  return { reshuffle: cast, destroy: function () { clear(); io.disconnect(); }, lastCast: first };
}

var Troupe = {
  version: '1.0.0', characters: RIG, palette: PALETTE, activities: ACTIVITIES, props: PROPS,
  travelActivities: TRAVEL, inPlaceActivities: IN_PLACE,
  figure: figure, mount: mount, ensureDefs: ensureDefs, defsMarkup: defsMarkup,
  propSvg: {
    ladder: function () { return '<svg viewBox="-10 -56 140 322" xmlns="http://www.w3.org/2000/svg">' + ladder(60) + '</svg>'; },
    chair: function (kind) { return '<svg viewBox="-6 92 150 166" xmlns="http://www.w3.org/2000/svg">' + chair(kind, 72, 170, 1) + '</svg>'; },
    pen: function (kind) { return '<svg viewBox="-16 -22 52 44" xmlns="http://www.w3.org/2000/svg">' + PENS[kind] + '</svg>'; },
    clipboard: function () { return '<svg viewBox="-34 -36 68 72" xmlns="http://www.w3.org/2000/svg">' + board(0, 0, 1) + '</svg>'; }
  }
};
