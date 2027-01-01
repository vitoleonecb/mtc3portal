"""Complete the existing rigs and generate new abstract troupe figures.

Reads rig.json (the four normalized originals), adds missing arms, recolors to
the palette, generates new figures in the same style, writes rig2.json.
"""
import json, re, math
from svgpathtools import parse_path
from apply_arm_poses import apply_arm_poses

TOP, BASE, PAD = 20, 250, 14
INK = '#1d1416'
PAL = dict(red='#994242', tan='#D2A478', green='#57A15E', grey='#D9D9D9',
           olive='#D2C878', sky='#78C6D2', blue='#7886D2', orchid='#C978D2')

def f(v): return f'{v:.1f}'

def sample(d, n=3000):
    p = parse_path(d)
    return [p.point(i / n) for i in range(n + 1)]

def edges(pts, y, tol=1.5):
    xs = [z.real for z in pts if abs(z.imag - y) < tol]
    return min(xs), max(xs)

# ---------- arm shapes (side: -1 left, +1 right) ----------
def arm(pts, side, style, y_a, y_b, span, cls, length=None):
    xl, xr = edges(pts, y_a)
    ax = (xl + 2) if side < 0 else (xr - 2)
    A = (ax, y_a)
    s = side
    if style == 'loop':
        xl2, xr2 = edges(pts, y_b)
        B = ((xl2 + 2) if s < 0 else (xr2 - 2), y_b)
        d = f'M{f(A[0])} {f(A[1])}C{f(A[0]+s*span)} {f(A[1]-span*.9)} {f(A[0]+s*span*1.25)} {f(A[1]+span*.25)} {f(B[0])} {f(B[1])}'
        return dict(cls=cls, pivot=[round(A[0], 1), round(A[1], 1)], fill=None, lines=[d])
    if style == 'line':
        L = length or span * 2.2
        d = f'M{f(A[0])} {f(A[1])}C{f(A[0]+s*4)} {f(A[1]+L*.3)} {f(A[0]+s*span*.55)} {f(A[1]+L*.8)} {f(A[0]+s*span*.3)} {f(A[1]+L)}'
        return dict(cls=cls, pivot=[round(A[0], 1), round(A[1], 1)], fill=None, lines=[d])
    if style == 'flap':
        xl2, xr2 = edges(pts, y_b)
        B = ((xl2 + 3) if s < 0 else (xr2 - 3), y_b)
        curve = f'C{f(A[0]+s*span)} {f(A[1]+(y_b-y_a)*.15)} {f(A[0]+s*span*.9)} {f(y_b-(y_b-y_a)*.05)} {f(B[0])} {f(B[1])}'
        return dict(cls=cls, pivot=[round(A[0], 1), round(A[1], 1)],
                    fill=f'M{f(A[0])} {f(A[1])}{curve}L{f(A[0]-s*3)} {f((A[1]+B[1])/2)}Z',
                    lines=[f'M{f(A[0])} {f(A[1])}{curve}'])
    raise ValueError(style)

# ---------- head shapes, drawn from right neck R to left neck L ----------
def head(kind, R, L, hh, ln):
    ncx = (R[0] + L[0]) / 2; yn = R[1]; t = yn - hh
    if kind == 'beakR':
        T = (ncx + ln, t)
        return (f'C{f(R[0]+ln*.35)} {f(yn-hh*.45)} {f(T[0]-6)} {f(T[1]+5)} {f(T[0])} {f(T[1])}'
                f'C{f(T[0]+4)} {f(T[1]-4)} {f(L[0]-hh*.5)} {f(t-hh*.15)} {f(L[0]-hh*.35)} {f(yn-hh*.45)}'
                f'C{f(L[0]-hh*.25)} {f(yn-hh*.2)} {f(L[0]-2)} {f(yn-4)} {f(L[0])} {f(L[1])}'), (ncx + ln * .45, t + hh * .35), 1
    if kind == 'beakL':
        T = (ncx - ln, t)
        return (f'C{f(R[0]+2)} {f(yn-4)} {f(R[0]+hh*.25)} {f(yn-hh*.2)} {f(R[0]+hh*.35)} {f(yn-hh*.45)}'
                f'C{f(R[0]+hh*.5)} {f(t-hh*.15)} {f(T[0]-4)} {f(T[1]-4)} {f(T[0])} {f(T[1])}'
                f'C{f(T[0]+6)} {f(T[1]+5)} {f(L[0]-ln*.35)} {f(yn-hh*.45)} {f(L[0])} {f(L[1])}'), (ncx - ln * .45, t + hh * .35), -1
    if kind == 'hook':
        return f'C{f(ncx+hh*1.7)} {f(yn-hh*1.6)} {f(ncx-hh*.95)} {f(yn-hh*.95)} {f(L[0])} {f(L[1])}', (ncx + hh * .35, yn - hh * .65), 1
    if kind == 'hood':
        return f'C{f(R[0]+hh*2.5)} {f(yn-hh*.95)} {f(L[0]-hh*1.15)} {f(yn-hh*1.55)} {f(L[0])} {f(L[1])}', (ncx + hh * .5, yn - hh * .6), 1
    if kind == 'knob':
        m = (ncx + hh * .15, t)
        return (f'C{f(R[0]+hh*.75)} {f(yn-hh*.15)} {f(m[0]+hh*.75)} {f(t)} {f(m[0])} {f(m[1])}'
                f'C{f(m[0]-hh*.7)} {f(t)} {f(L[0]-hh*.7)} {f(yn-hh*.2)} {f(L[0])} {f(L[1])}'), (ncx + hh * .25, yn - hh * .55), 1
    if kind == 'flat':
        w = hh * .9
        return (f'C{f(R[0]+w*.5)} {f(yn)} {f(R[0]+w)} {f(yn-hh*.2)} {f(R[0]+w)} {f(yn-hh*.55)}'
                f'C{f(R[0]+w+2)} {f(t+3)} {f(R[0]+w*.6)} {f(t)} {f(ncx)} {f(t+1)}'
                f'C{f(L[0]-w*.7)} {f(t+2)} {f(L[0]-w*.45)} {f(yn-hh*.35)} {f(L[0])} {f(L[1])}'), (ncx + w * .35, yn - hh * .55), 1
    if kind == 'twin':
        a, b = (ncx + hh * .55, t), (ncx - hh * .6, t + hh * .12)
        return (f'C{f(R[0]+hh*.35)} {f(yn-hh*.35)} {f(a[0]+2)} {f(a[1]+hh*.3)} {f(a[0])} {f(a[1])}'
                f'C{f(a[0]-4)} {f(a[1]+hh*.3)} {f(ncx)} {f(t+hh*.45)} {f(ncx-2)} {f(t+hh*.42)}'
                f'C{f(ncx-6)} {f(t+hh*.2)} {f(b[0]+3)} {f(b[1]-2)} {f(b[0])} {f(b[1])}'
                f'C{f(b[0]-3)} {f(b[1]+hh*.4)} {f(L[0]-4)} {f(yn-hh*.3)} {f(L[0])} {f(L[1])}'), (ncx + hh * .2, yn - hh * .45), 1
    raise ValueError(kind)

def figure(p):
    yn, yh = TOP + p['hh'], p['hip']
    ncx, hcx, hw = p['ncx'], p['hcx'], p['hw']
    R, L = (ncx + p['nr'], yn), (ncx - p['nl'], yn)
    fx, lw, fl = p['fx'], p['legw'], p['flare']
    hd, eye, facing = head(p['head'], R, L, p['hh'], p.get('ln', 0))
    body_h = yh - yn
    d = (f'M{f(fx)} {BASE}'
         f'C{f(fx+lw*.55)} {BASE} {f(hcx+hw+fl)} {f(yh+(BASE-yh)*.45)} {f(hcx+hw)} {f(yh)}'
         f'C{f(hcx+hw+p["bR"])} {f(yh-body_h*.3)} {f(R[0]+p["sR"])} {f(yn+body_h*.35)} {f(R[0])} {f(R[1])}'
         + hd +
         f'C{f(L[0]-p["sL"])} {f(yn+body_h*.35)} {f(hcx-hw-p["bL"])} {f(yh-body_h*.3)} {f(hcx-hw)} {f(yh)}'
         f'C{f(hcx-hw-fl)} {f(yh+(BASE-yh)*.45)} {f(fx-lw*.55)} {BASE} {f(fx)} {BASE}Z')
    split = f'M{f(fx)} {BASE}C{f(fx-3)} {f(BASE-(BASE-yh)*.3)} {f(fx+4)} {f(yh+(BASE-yh)*.55)} {f(fx+1)} {f(yh+12)}'
    ex, ey = eye
    eyed = f'M{f(ex-3)} {f(ey+1)}C{f(ex-1.5)} {f(ey-2.5)} {f(ex+3)} {f(ey-3.5)} {f(ex+2.5)} {f(ey+1)}'
    outline = [d, split, eyed]
    if p.get('detail'):  # an inner contour line, like the originals' doubled edges
        outline.append(f'M{f(R[0]-2)} {f(yn+6)}C{f(R[0]+p["sR"]*.4)} {f(yn+body_h*.4)} {f(hcx+hw*.3)} {f(yh-body_h*.25)} {f(hcx+hw*.2)} {f(yh-4)}')
    pts = sample(d)
    ya, yb = yn + body_h * .12, yn + body_h * .62
    back, front = (-1, 1) if facing > 0 else (1, -1)
    arms = [arm(pts, back, p['armB'][0], ya, yb, p['armB'][1]*1.55, 'armB'),
            arm(pts, front, p['armF'][0], ya + 4, yb + 6, p['armF'][1]*1.55, 'armF')]
    return dict(id=p['id'], name=p['name'], color=PAL[p['color']], ink=INK, scale=p['scale'], facing=facing,
                fills=[dict(d=d, rule='nonzero')], outline=outline, arms=arms,
                neck=yn, hip=yh, split=fx, headPivot=[ncx, yn + 2],
                hips=[[hcx - hw * .5, yh], [hcx + hw * .5, yh]], shape=p['shape'])

# ---------- normalize any figure into the shared canvas ----------
def tfd(d, s, tx, ty):
    return re.sub(r'(\d+\.\d{2})\d+', r'\1', parse_path(d).scaled(s).translated(complex(tx, ty)).d())

def normalize(c):
    ds = [x['d'] for x in c['fills']] + c['outline'] + [l for a in c['arms'] for l in a['lines']] + [a['fill'] for a in c['arms'] if a['fill']]
    bb = [parse_path(d).bbox() for d in ds]
    x0, x1 = min(b[0] for b in bb), max(b[1] for b in bb)
    y0, y1 = min(b[2] for b in bb), max(b[3] for b in bb)
    s = (BASE - TOP) / (y1 - y0); tx, ty = PAD - x0 * s, TOP - y0 * s
    P = lambda q: [round(q[0] * s + tx, 1), round(q[1] * s + ty, 1)]
    c = dict(c)
    c['w'] = round((x1 - x0) * s + 2 * PAD, 1)
    c['fills'] = [dict(d=tfd(x['d'], s, tx, ty), rule=x['rule']) for x in c['fills']]
    c['outline'] = [tfd(d, s, tx, ty) for d in c['outline']]
    c['arms'] = [dict(cls=a['cls'], pivot=P(a['pivot']), fill=tfd(a['fill'], s, tx, ty) if a['fill'] else None,
                      lines=[tfd(l, s, tx, ty) for l in a['lines']]) for a in c['arms']]
    c['neck'] = round(c['neck'] * s + ty, 1); c['hip'] = round(c['hip'] * s + ty, 1)
    c['split'] = round(c['split'] * s + tx, 1)
    c['headPivot'] = P(c['headPivot']); c['hips'] = [P(h) for h in c['hips']]
    pts = sample(c['fills'][0]['d'])
    m = min(pts, key=lambda z: z.imag); c['crown'] = [round(m.real, 1), round(m.imag, 1)]
    return c

# ---------- 1. complete the originals ----------
base = json.load(open('rig.json'))
by = {c['id']: c for c in base}
for c in base:
    c['scale'] = 1
sp = by['sprout']; pts = sample(sp['fills'][0]['d'])
body_h = sp['hip'] - sp['neck']
ya, yb = sp['neck'] + body_h * .18, sp['neck'] + body_h * .7
sp['arms'] = [arm(pts, 1, 'loop', ya, yb, 16, 'armB'), arm(pts, -1, 'line', ya + 3, yb, 14, 'armF', length=58)]
sh = by['shade']; pts = sample(sh['fills'][0]['d'])
body_h = sh['hip'] - sh['neck']
sh['arms'].append(arm(pts, 1, 'line', sh['neck'] + body_h * .2, 0, 12, 'armF', length=54))
sh['color'], sh['ink'] = PAL['grey'], INK
by['amber']['scale'], by['ember']['scale'], by['shade']['scale'] = 1.08, .9, .95
for c in base:
    c['shape'] = dict(sprout='S-curve stalk, beak back', ember='narrow column, long beak',
                      shade='hook head, thin stem', amber='bell body, big hood')[c['id']]
    # refresh normalized width bounds now that arms changed
    allx = []
    for a in c['arms']:
        for l in a['lines']:
            b = parse_path(l).bbox(); allx += [b[0], b[1]]
    lo, hi = min(allx + [PAD]), max(allx + [c['w'] - PAD])
    if lo < PAD or hi > c['w'] - PAD:
        shift = PAD - lo if lo < PAD else 0
        c['w'] = round(hi + shift + PAD, 1)
        if shift:  # move everything right
            mv = lambda d: re.sub(r'(\d+\.\d{2})\d+', r'\1', parse_path(d).translated(shift).d())
            c['fills'] = [dict(d=mv(x['d']), rule=x['rule']) for x in c['fills']]
            c['outline'] = [mv(d) for d in c['outline']]
            for a in c['arms']:
                a['lines'] = [mv(l) for l in a['lines']]
                if a.get('fill'): a['fill'] = mv(a['fill'])
                a['pivot'][0] = round(a['pivot'][0] + shift, 1)
            c['split'] = round(c['split'] + shift, 1)
            c['headPivot'][0] = round(c['headPivot'][0] + shift, 1)
            for h in c['hips']: h[0] = round(h[0] + shift, 1)
            c['crown'][0] = round(c['crown'][0] + shift, 1)

# ---------- 2. new figures ----------
NEW = [
 dict(id='wick', name='Wick', color='blue', scale=1.08, shape='very tall reed, hook head', head='hook', hh=30, ncx=40, nr=4, nl=4,
      hip=170, hcx=41, hw=5, bR=6, bL=4, sR=4, sL=3, fx=42, legw=7, flare=1, armB=('line', 14), armF=('loop', 12)),
 dict(id='cue', name='Cue', color='orchid', scale=1.032, shape='pear body, round head', head='knob', hh=34, ncx=60, nr=7, nl=7,
      hip=176, hcx=60, hw=24, bR=22, bL=18, sR=2, sL=2, fx=62, legw=26, flare=10, armB=('flap', 18), armF=('line', 16), detail=True),
 dict(id='brio', name='Brio', color='olive', scale=1.02, shape='broad shoulders, long beak', head='beakR', hh=44, ln=58, ncx=50, nr=8, nl=7,
      hip=160, hcx=48, hw=8, bR=-2, bL=0, sR=38, sL=36, fx=48, legw=10, flare=2, armB=('loop', 22), armF=('loop', 18)),
 dict(id='fern', name='Fern', color='sky', scale=1.0, shape='leaning S-curve, beak back', head='beakL', hh=40, ln=50, ncx=66, nr=6, nl=6,
      hip=162, hcx=50, hw=9, bR=16, bL=-6, sR=-4, sL=10, fx=54, legw=10, flare=2, armB=('line', 16), armF=('loop', 16), detail=True),
 dict(id='tally', name='Tally', color='red', scale=.648, shape='short and round, flat cap', head='flat', hh=40, ncx=50, nr=9, nl=9,
      hip=196, hcx=50, hw=20, bR=26, bL=22, sR=14, sL=12, fx=50, legw=16, flare=3, armB=('loop', 18), armF=('line', 14)),
 dict(id='rook', name='Rook', color='green', scale=.95, shape='hunched, big belly, hood', head='hood', hh=46, ncx=70, nr=8, nl=9,
      hip=172, hcx=56, hw=14, bR=34, bL=4, sR=20, sL=14, fx=58, legw=14, flare=4, armB=('loop', 20), armF=('flap', 16)),
 dict(id='juno', name='Juno', color='grey', scale=1.0, shape='hourglass, two-point head', head='twin', hh=42, ncx=52, nr=7, nl=7,
      hip=168, hcx=52, hw=16, bR=-14, bL=-14, sR=18, sL=18, fx=52, legw=18, flare=8, armB=('loop', 18), armF=('loop', 18)),
 dict(id='mott', name='Mott', color='blue', scale=.9, shape='wide block, tilted cap', head='flat', hh=36, ncx=56, nr=12, nl=12,
      hip=180, hcx=56, hw=26, bR=10, bL=10, sR=22, sL=22, fx=56, legw=22, flare=2, armB=('flap', 16), armF=('loop', 16)),
 dict(id='lark', name='Lark', color='tan', scale=1.06, shape='long neck, short body, small beak', head='beakR', hh=26, ln=30, ncx=46, nr=4, nl=4,
      hip=176, hcx=50, hw=13, bR=20, bL=8, sR=2, sL=1, fx=52, legw=12, flare=3, armB=('line', 14), armF=('loop', 14)),
 dict(id='opal', name='Opal', color='sky', scale=.56, shape='teardrop body, big round head', head='knob', hh=58, ncx=54, nr=10, nl=10,
      hip=190, hcx=54, hw=12, bR=30, bL=30, sR=10, sL=10, fx=54, legw=10, flare=0, armB=('loop', 16), armF=('line', 16)),
 dict(id='pip', name='Pip', color='olive', scale=.408, shape='small and skinny, short beak back', head='beakL', hh=38, ln=34, ncx=50, nr=5, nl=5,
      hip=164, hcx=48, hw=7, bR=6, bL=4, sR=4, sL=6, fx=48, legw=8, flare=1, armB=('loop', 14), armF=('line', 14)),
]
out = base + [normalize(figure(p)) for p in NEW]
for c in out:
    # The eye stroke can move independently during character-specific rehearsals.
    c['eyeOutlineIndex'] = len(c['outline']) - 1 if c['id'] in ('sprout', 'ember', 'shade', 'amber') else 2
    if c['id'] == 'tally':
        c['headScale'] = 1.5
        c['neckBridge'] = dict(left=[43.36, 59.31], right=[61.42, 59.31],
                               lowerLeft=[38.87, 76], lowerRight=[66.61, 76])
    if c['id'] == 'mott':
        # Keep the cap outline and neck points, with a small rise on the right.
        old_cap = ('C 97.31,22.18 82.26,19.17 50.74,20.17 '
                   'C 15.92,21.18 24.05,42.65 38.70,55.30')
        new_cap = ('C 97.31,17.18 82.26,15.17 50.74,22.17 '
                   'C 15.92,24.18 24.05,42.65 38.70,55.30')
        c['fills'][0]['d'] = c['fills'][0]['d'].replace(old_cap, new_cap)
        c['outline'][0] = c['outline'][0].replace(old_cap, new_cap)
    if c['id'] == 'cue':
        # Give the lower body a broad, rounded pear profile and a smooth
        # transition into the legs. The head and shoulder points stay put.
        old_right_leg = 'C 59.82,250.0 77.52,209.3 67.52,176.0'
        new_right_leg = 'C 59.82,250.0 67.52,209.3 74.52,176.0'
        old_right = 'C 89.52,139.4 52.52,96.7 50.52,54.0'
        new_right = 'C 103.02,139.40 52.52,96.70 50.52,54.00'
        old_left = 'C 34.52,96.70 1.52,139.40 19.52,176.0'
        new_left = 'C 34.52,96.70 -11.98,139.40 12.52,176.00'
        old_left_leg = 'C 9.52,209.3 31.22,250.0 45.52,250.0'
        new_left_leg = 'C 19.52,209.3 31.22,250.0 45.52,250.0'
        def reshape_pear(d):
            return (d.replace(old_right_leg, new_right_leg)
                     .replace(old_right, new_right)
                     .replace(old_left, new_left)
                     .replace(old_left_leg, new_left_leg))
        c['fills'][0]['d'] = reshape_pear(c['fills'][0]['d'])
        c['outline'][0] = reshape_pear(c['outline'][0])
    if c['id'] == 'fern':
        # These join points are in the normalized 262-unit rig coordinates.
        c['headScale'] = 1.69
        c['neckBridge'] = dict(left=[57.70, 61.88], right=[69.58, 61.88],
                               lowerLeft=[53.2, 79], lowerRight=[68.7, 79])
        # This separate torso detail reads as a stray third arm.
        c['outline'] = [d for i, d in enumerate(c['outline']) if i != 3]
    if c['id'] == 'shade':
        # The outer right contour is already in outline[0]. The second
        # shoulder-to-hip curve in outline[1] doubles it as a thin sliver.
        c['outline'][1] = c['outline'][1].replace(
            ' C 46.55,97.11 34.02,136.85 51.40,153.01', '')
    for a in c['arms']:
        a.setdefault('fill', None)
apply_arm_poses(out)
json.dump(out, open('rig2.json', 'w'), separators=(',', ':'))
print(len(out), 'figures', sum(len(json.dumps(c)) for c in out), 'bytes')
for c in out: print(c['id'], c['color'], c['w'], [a['cls'] for a in c['arms']])
