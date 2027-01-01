/* Troupe: animated SVG theater-crew characters.
 * No dependencies. Pair with troupe.css. See README.md for the full contract.
 */
var RIG = __RIG__;

var PALETTE = ['#994242', '#D2A478', '#57A15E', '#D9D9D9', '#D2C878', '#78C6D2', '#7886D2', '#C978D2'];
var INK = '#1d1416';
var ACTIVITIES = {
  walk: 'Walk', carry: 'Carry a plank', idle: 'Idle', wave: 'Wave', hop: 'Hop', rehearse: 'Rehearse',
  climb: 'Climb', raise: 'Hands up', squat: 'Squat', sit: 'Sit', write: 'Write',
  place: 'Place a prop', cart: 'Pull a lumber cart', strike: 'Hammer during strike', sweep: 'Sweep the stage', hang: 'Hang a light'
};
var PROPS = {
  sit: { director: "Director's chair", stool: 'Stool', folding: 'Rehearsal chair' },
  write: { pencil: 'Pencil', pen: 'Pen', marker: 'Marker' }
};
var TRAVEL = ['walk', 'carry', 'cart'];
var IN_PLACE = ['idle', 'wave', 'hop', 'rehearse', 'climb', 'raise', 'squat', 'sit', 'write', 'place', 'strike', 'sweep', 'hang'];

function n(v) { return (+v).toFixed(1); }
// Safari offsets nonzero CSS transform origins on scaled SVG figures.
// Translate the joint to local zero, animate there, then restore art coordinates.
function pivotGroup(cls, org, inner, extra) {
    return '<g transform="translate(' + org[0] + ' ' + org[1] + ')">' +
      '<g class="' + cls + '" style="transform-origin:0px 0px' + (extra || '') + '">' +
      '<g transform="translate(' + (-org[0]) + ' ' + (-org[1]) + ')">' + inner + '</g></g></g>';
  }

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

function scaledHeadArt(c, art) {
  var scale = c.headScale || 1;
  if (scale === 1) return art;
  var x = c.headPivot[0], y = c.headPivot[1];
  return '<g transform="translate(' + n(x * (1 - scale)) + ' ' + n(y * (1 - scale)) + ') scale(' + scale + ')">' + art + '</g>';
}

// Fill the space between a scaled head and the original body silhouette.
// Only the two outside curves have strokes, so there is no line across the neck.
function neckBridge(c) {
  if (!c.neckBridge || !c.headScale || c.headScale === 1) return '';
  var b = c.neckBridge, s = c.headScale, p = c.headPivot;
  var left = [p[0] + (b.left[0] - p[0]) * s, p[1] + (b.left[1] - p[1]) * s];
  var right = [p[0] + (b.right[0] - p[0]) * s, p[1] + (b.right[1] - p[1]) * s];
  var l = 'M' + n(left[0]) + ' ' + n(left[1]) + 'C' + n(left[0] + 1) + ' ' + n(left[1] + 7) + ' ' + n(b.lowerLeft[0] + 1) + ' ' + n(b.lowerLeft[1] - 7) + ' ' + n(b.lowerLeft[0]) + ' ' + n(b.lowerLeft[1]);
  var r = 'M' + n(b.lowerRight[0]) + ' ' + n(b.lowerRight[1]) + 'C' + n(b.lowerRight[0] + 1) + ' ' + n(b.lowerRight[1] - 7) + ' ' + n(right[0] - 1) + ' ' + n(right[1] + 7) + ' ' + n(right[0]) + ' ' + n(right[1]);
  var fill = l + 'L' + n(b.lowerRight[0]) + ' ' + n(b.lowerRight[1]) + r.slice(r.indexOf('C')) + 'Z';
  return '<path d="' + fill + '" fill="var(--tr-body)"/>' +
    '<path d="' + l + r + '" fill="none" stroke="var(--tr-ink)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>';
}

/* Stage-work props and arm targets share figure coordinates. Arm roots
 * follow the torso poses while their endpoints track each prop. */
function workScene(c, act) {
  if (['place', 'cart', 'strike', 'sweep', 'hang'].indexOf(act) < 0) return null;
  var x = c.w + 12, y = c.hip + 12, rear = '', front = '', hands = [];
  function rect(x, y, w, h, color, cls) {
    return '<rect class="' + (cls || '') + '" x="' + n(x) + '" y="' + n(y) + '" width="' + w + '" height="' + h + '" rx="2" fill="' + color + '" stroke="var(--tr-ink)" stroke-width="3"/>';
  }
  function arm(a, h, pose) {
    var p = a.pivot;
    if ((act === 'place' || act === 'strike') && (pose === 1 || pose === 2)) {
      var amount = act === 'strike' ? 0 : (pose === 1 ? .22 : .07);
      var angle = (act === 'strike' ? (pose === 1 ? -12 : 14) : (pose === 1 ? 22 : 7)) * Math.PI / 180;
      var cx = (c.hips[0][0] + c.hips[1][0]) / 2, cy = c.hip;
      var dx = p[0] - cx, dy = p[1] - cy;
      p = [cx + dx * Math.cos(angle) - dy * Math.sin(angle),
           cy + dx * Math.sin(angle) + dy * Math.cos(angle) + (250 - cy) * amount];
    }
    if (act === 'cart') {
      var cartAngle = (pose === 1 ? -10 : -14) * Math.PI / 180;
      var cartDrop = pose === 1 ? -2 : 2;
      var cartHip = (c.hips[0][0] + c.hips[1][0]) / 2;
      var ax = p[0] - cartHip, ay = p[1] - c.hip;
      p = [cartHip + ax * Math.cos(cartAngle) - ay * Math.sin(cartAngle),
           c.hip + ax * Math.sin(cartAngle) + ay * Math.cos(cartAngle) + cartDrop];
    }
    if (act === 'sweep') {
      var sweepAngle = (pose === 1 ? -7 : (pose === 2 ? 3 : 6)) * Math.PI / 180;
      var shift = pose === 1 ? -5 : (pose === 2 ? 2 : 5);
      var hipX = (c.hips[0][0] + c.hips[1][0]) / 2;
      var sx = p[0] - hipX, sy = p[1] - c.hip;
      p = [hipX + shift + sx * Math.cos(sweepAngle) - sy * Math.sin(sweepAngle),
           c.hip + sx * Math.sin(sweepAngle) + sy * Math.cos(sweepAngle)];
    }
    if (act === 'hang' && (pose === 1 || pose === 2)) p = [p[0], p[1] - 5];
    var bend = (h[0] < p[0] ? -12 : 12);
    return 'M' + n(p[0]) + ' ' + n(p[1]) + 'Q' + n(p[0] + bend) + ' ' + n((p[1] + h[1]) / 2 + 12) + ' ' + n(h[0]) + ' ' + n(h[1]);
  }
  if (act === 'place') {
    var gx = c.w - 3, gy = 238, tx = x + 24, ty = y - 12;
    rear = rect(x - 4, y, 58, 7, '#D2A478') + beam('M' + x + ' ' + (y + 7) + 'V250M' + (x + 46) + ' ' + (y + 7) + 'V250', '#D2A478', 4);
    front = '<g class="tr-work-box" style="--tr-lift-x:12px;--tr-lift-y:' + n(ty - 26 - gy) + 'px;--tr-place-x:' + n(tx - gx) + 'px;--tr-place-y:' + n(ty - gy) + 'px">' + rect(gx - 12, gy - 12, 24, 24, '#D2C878') + '<path d="M' + gx + ' ' + (gy - 12) + 'v24" stroke="var(--tr-ink)" stroke-width="3"/></g>';
    hands = c.arms.map(function (a, i) {
      var dx = i ? 12 : -12;
      return [[a.pivot[0] + (i ? 18 : -18), a.pivot[1] + 48], [gx + dx, gy], [gx + 12 + dx, ty - 26], [tx + dx, ty]];
    });
  } else if (act === 'cart') {
    var grip = [c.w - 2, c.hip - 8];
    rear = beam('M' + grip[0] + ' ' + grip[1] + 'L' + (x + 18) + ' 222', '#D2A478', 4) + rect(x + 2, 220, 76, 12, '#D2A478');
    for (var i = 0; i < 3; i++) rear += rect(x - 2 + i * 3, 210 - i * 9, 82, 8, i % 2 ? '#D2C878' : '#D2A478');
    [x + 16, x + 65].forEach(function (wx) {
      rear += pivotGroup('tr-cart-wheel', [wx, 241], '<circle cx="' + wx + '" cy="241" r="9" fill="#D9D9D9" stroke="var(--tr-ink)" stroke-width="3"/><path d="M' + (wx - 7) + ' 241h14M' + wx + ' 234v14" stroke="var(--tr-ink)" stroke-width="2"/>');
    });
    hands = c.arms.map(function (a, i) {
      var rest = i ? grip : [a.pivot[0] - 30, a.pivot[1] + 35];
      var step = i ? grip : [rest[0] - 8, rest[1] - 8];
      return [rest, step, rest, rest];
    });
  } else if (act === 'strike') {
    var hy = c.hip - 12, hx = x + 4;
    // Each original bench piece falls into the pile, rather than swapping art.
    function piece(px, py, w, h, dx, dy, turn, color) {
      return pivotGroup('tr-bench-piece', [px + w / 2, py + h / 2], rect(px, py, w, h, color),
        ';--tr-fall-x:' + n(dx) + 'px;--tr-fall-y:' + n(dy) + 'px;--tr-fall-turn:' + turn + 'deg');
    }
    var legLength = 250 - (hy + 15);
    rear = piece(x + 8, hy + 8, 55, 7, 0, 232 - hy, -7, '#D2A478') +
      piece(x + 9, hy + 15, 6, legLength, 18, 242 - (hy + 15 + legLength / 2), 78, '#D2A478') +
      piece(x + 55, hy + 15, 6, legLength, -14, 243 - (hy + 15 + legLength / 2), -82, '#D2A478');
    front = piece(x + 10, hy, 47, 8, 4, 234 - hy, 9, '#D2C878') + '<g transform="translate(' + hx + ' ' + hy + ')"><g class="tr-hammer-grip"><g class="tr-work-hammer" style="transform-origin:0px 0px">' + rect(-3, -33, 6, 38, '#D2A478') + rect(-13, -39, 26, 10, '#D9D9D9') + '</g></g></g>';
    front += '<path class="tr-strike-impact" d="M' + (hx + 35) + ' ' + (hy - 12) + 'v-8m8 12l6 -6m-24 6l-6 -6" fill="none" stroke="var(--tr-ink)" stroke-width="3" stroke-linecap="round"/>';
    hands = c.arms.map(function (a, i) {
      var rest = i ? [hx, hy] : [a.pivot[0] - 16, a.pivot[1] + 42];
      return [rest, i ? [hx - 20, hy - 18] : [rest[0] - 12, rest[1] - 8],
        i ? [hx, hy] : [rest[0] + 18, rest[1] + 5], rest];
    });
  } else if (act === 'hang') {
    var lx = x + 16, ly = c.hip - 20, hungY = 36;
    rear = beam('M' + (c.w - 8) + ' 8H' + (x + 62), '#D9D9D9', 4) +
      beam('M' + (x + 58) + ' 8V250M' + (x + 45) + ' 250h26', '#D9D9D9', 3);
    front = '<g class="tr-hang-light" style="--tr-light-rise:' + n(hungY - ly) + 'px">' +
      '<path class="tr-light-beam" d="M' + (lx - 9) + ' ' + (ly + 12) + 'L' + (lx - 24) + ' ' + (ly + 112) + 'H' + (lx + 30) + 'L' + (lx + 9) + ' ' + (ly + 12) + 'Z" fill="#D2C878" opacity=".24"/>' +
      '<path d="M' + (lx - 16) + ' ' + (ly + 2) + 'V' + (ly - 18) + 'H' + (lx + 16) + 'V' + (ly + 2) + 'M' + lx + ' ' + (ly - 18) + 'v-10" fill="none" stroke="var(--tr-ink)" stroke-width="3" stroke-linejoin="round"/>' +
      rect(lx - 13, ly - 8, 26, 22, '#7886D2') + rect(lx - 10, ly + 9, 20, 5, '#D2C878') +
      rect(lx - 4, ly - 31, 8, 6, '#D9D9D9') + '</g>';
    hands = c.arms.map(function (a, i) {
      var side = i ? 16 : -16;
      return [[lx + side, ly + 2], [lx + side, hungY + 2],
        i ? [lx, 8] : [lx + side, hungY + 2],
        [a.pivot[0] + (i ? 18 : -18), a.pivot[1] + 48]];
    });
  } else {
    var bx = x, by = c.hip - 20;
    front = '<g transform="translate(' + bx + ' ' + by + ')"><g class="tr-work-broom" style="transform-origin:0px 0px">' + beam('M0 -22V' + (238 - by), '#D2A478', 3) + rect(-13, 238 - by, 26, 10, '#D2C878') + '<path d="M-7 ' + (241 - by) + 'v7m7 -7v7m7 -7v7" stroke="var(--tr-ink)" stroke-width="2"/></g></g>';
    front += '<path class="tr-sweep-dust" d="M' + (bx + 20) + ' 248h8m5 -3h6m-12 -5h4" stroke="#D2A478" stroke-width="3" stroke-linecap="round"/>';
    hands = c.arms.map(function (a, i) {
      var rest = i ? [bx, by] : [a.pivot[0] - 18, a.pivot[1] + 48];
      return [rest, i ? rest : [rest[0] - 10, rest[1] - 3],
        i ? rest : [rest[0] - 3, rest[1]], rest];
    });
  }
  var arms = c.arms.map(function (a, i) {
    var paths = hands[i].map(function (h, pose) { return arm(a, h, pose); });
    var style = paths.length > 1 ? '--tr-hand-rest:path(\'' + paths[0] + '\');--tr-hand-low:path(\'' + paths[1] + '\');--tr-hand-lift:path(\'' + paths[2] + '\');--tr-hand-place:path(\'' + paths[3] + '\')' : '';
    return '<path class="tr-work-arm" style="' + style + '" d="' + paths[0] + '" fill="none" stroke="var(--tr-ink)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>';
  }).join('');
  return { behind: rear, front: arms + front, width: c.w + (act === 'cart' ? 104 : (act === 'strike' ? 110 : 84)) };
}

/* ---------- shared clip paths (one hidden <svg> per document) ---------- */
function defsMarkup() {
  var big = 4000;
  return RIG.map(function (c) {
    function r(id, x, y, w, h) { return '<clipPath id="tr-' + c.id + '-' + id + '"><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"/></clipPath>'; }
    return r('head', -big, -big, 2 * big, big + c.neck + (c.neckBridge ? 0 : 3)) + r('body', -big, c.neck - 3, 2 * big, c.hip - c.neck + 6) +
           r('legL', -big, c.hip - 3, big + c.split, big) + r('legR', c.split, c.hip - 3, big, big);
  }).join('');
}
// Safari does not implement CSS `d` interpolation. Sample the supported body
// animation clock instead, so offscreen pauses and Studio controls stay in sync.
var WORK_ARM_TIMELINES = {
  place: [[0,0],[.1,0],[.25,1],[.4,2],[.55,3],[.7,3],[.8,2],[.92,1],[1,0]],
  cart: [[0,0],[.08,0],[.25,1],[.48,0],[.58,0],[.75,1],[.98,0],[1,0]],
  strike: [[0,0],[.1,0],[.22,1],[.29,2],[.38,0],[.48,1],[.55,2],[.6,2],[.72,0],[1,0]],
  sweep: [[0,0],[.15,0],[.4,1],[.56,1],[.75,2],[1,0]],
  hang: [[0,0],[.1,0],[.3,1],[.35,1],[.44,2],[.58,2],[.72,3],[.9,3],[1,0]]
};
var workArmCache = new WeakMap();
function workEase(t) {
  // CSS ease-in-out: cubic-bezier(.42,0,.58,1).
  var lo = 0, hi = 1, u = t;
  for (var i = 0; i < 18; i++) {
    u = (lo + hi) / 2;
    var x = 3 * (1-u) * (1-u) * u * .42 + 3 * (1-u) * u * u * .58 + u*u*u;
    if (x < t) lo = u; else hi = u;
  }
  return 3 * (1-u) * u*u + u*u*u;
}
function syncWorkArms(root) {
  var doc = root.ownerDocument || root, win = doc.defaultView;
  if (!win || win.CSS.supports('d', 'path("M0 0L1 1")')) return;
  var reduced = win.matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.querySelectorAll('.tr-fig').forEach(function (svg) {
    var act = Object.keys(WORK_ARM_TIMELINES).find(function (a) { return svg.classList.contains('tr-a-' + a); });
    if (!act) return;
    var body = svg.querySelector('.tr-body'), animation = body && body.getAnimations()[0];
    var progress = !reduced && animation ? animation.effect.getComputedTiming().progress : 0;
    if (progress == null) progress = 0;
    var timeline = WORK_ARM_TIMELINES[act], index = 0;
    while (index < timeline.length - 2 && progress > timeline[index+1][0]) index++;
    var from = timeline[index], to = timeline[index+1];
    var t = workEase(Math.max(0, Math.min(1, (progress-from[0])/(to[0]-from[0]))));
    svg.querySelectorAll('.tr-work-arm').forEach(function (path) {
      var poses = workArmCache.get(path);
      if (!poses) {
        poses = ['rest','low','lift','place'].map(function (name) {
          return (path.style.getPropertyValue('--tr-hand-' + name).match(/-?\d*\.?\d+/g) || []).map(Number);
        });
        workArmCache.set(path, poses);
      }
      if (poses.some(function (p) { return p.length !== 6; })) return;
      var values = poses[from[1]].map(function (v, i) { return (v + (poses[to[1]][i]-v)*t).toFixed(3); });
      var d = 'M' + values[0] + ' ' + values[1] + 'Q' + values.slice(2).join(' ');
      if (path.getAttribute('d') !== d) path.setAttribute('d', d);
    });
  });
}
function ensureWorkArmMotion(doc) {
  var win = doc.defaultView;
  if (!win || win.CSS.supports('d', 'path("M0 0L1 1")')) return;
  if (doc.__troupeArmMotion) {
    if (doc.__troupeArmMotion.sync === syncWorkArms) return;
    doc.__troupeArmMotion.stop();
  }
  var frame = 0;
  function tick() {
    frame = 0;
    syncWorkArms(doc);
    if (doc.querySelector('.tr-work-arm')) frame = win.requestAnimationFrame(tick);
  }
  var observer = new win.MutationObserver(function () {
    if (!frame && doc.querySelector('.tr-work-arm')) frame = win.requestAnimationFrame(tick);
  });
  observer.observe(doc.body, {childList:true, subtree:true});
  doc.__troupeArmMotion = {sync:syncWorkArms, stop:function () { observer.disconnect(); win.cancelAnimationFrame(frame); }};
  frame = win.requestAnimationFrame(tick);
}

function ensureDefs(doc) {
  doc = doc || document;
  ensureWorkArmMotion(doc);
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
  var headScale = c.headScale || 1;
  var crown = [c.headPivot[0] + (c.crown[0] - c.headPivot[0]) * headScale,
               c.headPivot[1] + (c.crown[1] - c.headPivot[1]) * headScale];
  var propCrown = [crown[0], crown[1] - (act === 'carry' ? (c.carryPlankLift || 0) : 0)];
  var activeArms = c.activityArms && c.activityArms[act] || c.arms;
  var hc = [(c.hips[0][0] + c.hips[1][0]) / 2, c.hip];
  var behind = '', brd = '', pen = '';
  var work = workScene(c, act);
  if (work) behind = work.behind;
  if (act === 'climb') behind = ladder(hc[0]);
  if (act === 'sit') behind = chair(prop, hc[0], c.hip + +st + 1, fc);
  if (act === 'write') {
    var aF = activeArms.filter(function (a) { return a.cls === 'armF'; })[0];
    var px = aF.pivot[0], py = aF.pivot[1], hx = aF.hand[0], hy = aF.hand[1];
    var handDirection = aF.handDirection || [hx - px, hy - py];
    var th = Math.atan2(handDirection[1], handDirection[0]);
    var tx = hx + Math.cos(th) * 26 - px, ty = hy + Math.sin(th) * 26 - py, A = fc * -38 * Math.PI / 180;
    brd = board(px + tx * Math.cos(A) - ty * Math.sin(A) + fc * 8, py + tx * Math.sin(A) + ty * Math.cos(A) + 10, fc);
    pen = '<g transform="translate(' + n(hx) + ' ' + n(hy) + ') rotate(' + n(th * 180 / Math.PI) + ')">' + PENS[prop] + '</g>';
  }
  function G(cls, org, inner, extra) { return pivotGroup(cls, org, inner, extra); }
  function line(d, shapeScale) { return '<path d="' + d + '" fill="none" stroke="var(--tr-ink)" stroke-width="' +
    (shapeScale && shapeScale !== 1 ? (3 / shapeScale).toFixed(3) : '3') + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
  function art(p) {
    return '<g class="tr-k-' + p + '" clip-path="url(#tr-' + c.id + '-' + p + ')">' +
      c.fills.map(function (f) { return '<path class="tr-f" d="' + f.d + '" fill="var(--tr-body)" fill-rule="' + f.rule + '"/>'; }).join('') +
      c.outline.map(function (d, i) {
        var path = line(d, p === 'head' ? c.headScale : 1);
        return p === 'head' && i === c.eyeOutlineIndex ? '<g class="tr-eye">' + path + '</g>' : path;
      }).join('') + '</g>';
  }
  var arms = work ? '' : activeArms.map(function (a) {
    return G('tr-arm tr-' + a.cls, a.pivot, (a.fill ? '<path class="tr-f" d="' + a.fill + '" fill="var(--tr-body)"/>' : '') + a.lines.map(function (d) { return line(d); }).join('') + (a.cls === 'armF' ? pen : ''),
      a.pivot[0] < hc[0] ? '' : ';--tr-wd:-1');
  }).join('');
  var h = o.height ? 'height:' + o.height + 'px;' : '';
  var label = o.label || (c.name + ', ' + ACTIVITIES[act].toLowerCase());
  return '<svg class="tr-fig tr-a-' + act + '" viewBox="0 0 ' + (work ? work.width : c.w) + ' 262" role="img" aria-label="' + label + '" data-troupe="' + c.id + '" ' +
    'style="' + h + '--tr-body:' + color + ';--tr-ink:' + c.ink + ';--tr-fc:' + fc + ';--tr-sq:' + sq + 'px;--tr-st:' + st + 'px;--tr-pick-drop:' + n(legH * .22) + 'px;--tr-lift-drop:' + n(legH * .07) + 'px;--tr-light-stretch:' + (1 + 5 / legH).toFixed(4) + ';--tr-sweep-skew:' + n(Math.atan(5 / legH) * 180 / Math.PI) + 'deg;--tr-sweep-small:' + n(Math.atan(2 / legH) * 180 / Math.PI) + 'deg' + (o.flip ? ';transform:scaleX(-1)' : '') + '">' +
    behind + G('tr-root', [c.w / 2, 250],
      G('tr-legs', [c.split, 250], G('tr-lap', hc, G('tr-legL', c.hips[0], art('legL')) + G('tr-legR', c.hips[1], art('legR')))) +
      G('tr-body', hc, art('body') + brd + arms + G('tr-head', c.headPivot, neckBridge(c) + scaledHeadArt(c, art('head')) + (act === 'carry' ? G('tr-prop', propCrown, plank({ crown: propCrown })) : '')))) +
    (work ? work.front : '') + '</svg>';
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
      if (c.id === 'sprout' && act === 'walk') dur /= .7;
      if (act === 'cart') dur *= 1.25;
      el.className = 'tr-walker' + (rtl ? ' tr-rtl' : '');
      el.setAttribute('aria-hidden', 'true');
      el.style.cssText = '--tr-h:' + Math.round(size * c.scale * rnd(.94, 1.06)) + 'px;--tr-dur:' + dur.toFixed(1) + 's;--tr-delay:-' + rnd(0, dur).toFixed(1) + 's;--tr-rest:' + Math.round(rnd(15, 70)) + '%';
      // The cart is drawn to the right, so mirror it for rightward travel
      // to keep the load trailing behind the person pulling it.
      el.innerHTML = figure(c, { activity: act, flip: act === 'cart' ? !rtl : (rtl ? c.facing === 1 : c.facing === -1), color: cfg.randomColors ? pick(PALETTE) : c.color });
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
  figure: figure, mount: mount, ensureDefs: ensureDefs, defsMarkup: defsMarkup, syncWorkArms: syncWorkArms,
  propSvg: {
    ladder: function () { return '<svg viewBox="-10 -56 140 322" xmlns="http://www.w3.org/2000/svg">' + ladder(60) + '</svg>'; },
    chair: function (kind) { return '<svg viewBox="-6 92 150 166" xmlns="http://www.w3.org/2000/svg">' + chair(kind, 72, 170, 1) + '</svg>'; },
    pen: function (kind) { return '<svg viewBox="-16 -22 52 44" xmlns="http://www.w3.org/2000/svg">' + PENS[kind] + '</svg>'; },
    clipboard: function () { return '<svg viewBox="-34 -36 68 72" xmlns="http://www.w3.org/2000/svg">' + board(0, 0, 1) + '</svg>'; }
  }
};
