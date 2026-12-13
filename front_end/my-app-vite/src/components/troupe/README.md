# Troupe: animated theater-crew characters

Fifteen abstract figures that walk random routes across the site and do theater-crew activities in place. No dependencies: one JS file, one CSS file and inline SVG. Each figure is built at runtime from `rig.json`, so a change to the data changes every figure.

**Open `demo.html` first.** It shows the whole integration in under 40 lines.

## Files

| File | What it is |
|---|---|
| `troupe.js` | UMD build. `<script src="troupe.js">` gives `window.Troupe`. `require()` works too. |
| `troupe.esm.js` | ES module build. `import Troupe from './troupe.esm.js'`. Same code. |
| `troupe.css` | All layout and animation. Every class is prefixed `tr-`. Required. |
| `rig.json` | The character data (paths, part pivots, colors, facing, scale). It's already built into both JS files, and is kept here as the source of truth. |
| `demo.html` | A minimal working page: a header route, a stage and a footer route. |
| `svg/figures/*.svg` | One standalone SVG per figure, in a resting pose, with literal colors, for design tools, docs or a fallback. **Not** used at runtime. |
| `svg/props/*.svg` | The ladder, three chairs, three writing tools and the clipboard, standalone. |
| `src/troupe.src.js` | The source the builds come from. Edit this, not the builds. |
| `tools/build.js` | `node tools/build.js` rebuilds both JS files and every SVG in `svg/` from `src/` and `rig.json`. |
| `tools/build_rig.py`, `tools/gen.py` | Python scripts that produced `rig.json`: they normalize the original art and generate the new figures. Only needed to add or regenerate characters. |

## Quick start

```html
<link rel="stylesheet" href="/troupe/troupe.css">

<header style="position:relative; padding-bottom:96px">
  …
  <div data-troupe-lane="header" data-troupe-size="84"></div>
</header>

<section data-troupe-stage data-troupe-size="160" style="height:320px"></section>

<footer style="position:relative">
  <div data-troupe-lane="footer" data-troupe-edge="top" data-troupe-size="80"></div>
  …
</footer>

<script src="/troupe/troupe.js"></script>
<script>Troupe.mount();</script>
```

Call `Troupe.mount()` once per page, after the DOM is ready. In a single-page app, call `destroy()` when a route unmounts and `mount()` again on the next route.

## Markup

**Lanes** (routes figures walk across):
- `data-troupe-lane="<name>"` goes on an empty div, which must be a **direct child of a `position:relative` element**. Figures walk along that element's bottom edge, from left to right or right to left.
- `data-troupe-edge="top"` makes them walk along the parent's top edge instead (standing on it, sticking up above it).
- `data-troupe-size="84"` sets the figure height in px before each figure's own scale (0.68–1.08). The default is 80.
- Leave enough empty space above the edge for the figure, about the size value, so figures don't cover text. The header in the demo uses `padding-bottom:96px` for this.

**Stages** (figures doing an activity in place):
- `data-troupe-stage` goes on a container with a fixed height. The script makes it `position:relative`.
- `data-troupe-size="160"` sets the figure height in px. The default is 160.
- `--tr-floor: 8%` (CSS) sets how high the floor line sits above the bottom of the stage.

## API

```js
const t = Troupe.mount({
  chance: 1,            // probability the troupe appears on this load (e.g. 0.33 for one in three)
  walkers: 2,           // lanes used at once; automatically 1 below `narrow` px
  narrow: 600,
  actorsPerStage: 3,
  characters: null,     // restrict to ids, e.g. ['ember','opal']; default is all 15
  travel: ['walk','carry'],                 // activities used on lanes
  inPlace: ['idle','wave','hop','rehearse','climb','raise','squat','sit','write'],
  randomColors: true,   // pick a palette color per figure; false = each figure's default color
  onCast: list => {}    // gets [{where, id, activity, prop?, direction?}] after each cast
});
t.reshuffle();          // recast without a reload
t.destroy();            // remove everything and stop observers

Troupe.figure('ember', { activity:'sit', prop:'stool', color:'#78C6D2', height:160, flip:false });
// returns an SVG string; call Troupe.ensureDefs() once before inserting one yourself

Troupe.characters   // the rig data: id, name, color, scale, facing, shape …
Troupe.activities   // { walk:'Walk', … }
Troupe.props        // { sit:{director,stool,folding}, write:{pencil,pen,marker} }
Troupe.palette      // the 8 allowed colors
Troupe.propSvg.ladder() / .chair('stool') / .pen('marker') / .clipboard()
```

## Characters

Sprout, Ember, Shade and Amber are the client's originals, cleaned up and rigged. Wick, Cue, Brio, Fern, Tally, Rook, Juno, Mott, Lark, Opal and Pip are new, drawn in the same style. Every figure has all six parts, so every activity works on every figure.

## Activities and props

| Activity | Where it's used | Prop |
|---|---|---|
| walk, carry | lanes | carry: a plank balanced on the head |
| idle, wave, hop, rehearse | stages | none |
| climb | stages | ladder |
| raise (hands up), squat | stages | none |
| sit | stages | director's chair, stool or rehearsal chair (`prop: 'director' \| 'stool' \| 'folding'`) |
| write | stages | clipboard plus pencil, pen or marker (`prop: 'pencil' \| 'pen' \| 'marker'`) |

## Rules to keep (the design contract)

1. **Colors:** figure bodies and props use only the 8 palette colors (`#994242 #D2A478 #57A15E #D9D9D9 #D2C878 #78C6D2 #7886D2 #C978D2`) plus the dark ink `#1d1416`. Don't add colors.
2. **Canvas:** every figure is 262 units tall, with feet on y=250, 14 units of side padding and a stroke of 3. Don't resize the paths. Scale with `height` or `data-troupe-size`.
3. **Parts:** `head`, `body`, `armB`, `armF`, `legL`, `legR`, each pivoting at a fixed point stored in `rig.json`. Activities only rotate, move or scale these parts.
4. **Don't get in the way:** walkers and actors have `pointer-events:none` and `aria-hidden="true"`. They're decoration, so never put links or controls on them.
5. **Performance:** animate only `transform`, plus `stroke-dashoffset` for the writing lines. Animations pause off screen (IntersectionObserver), there's one walker on narrow screens, and keep the total on screen to about five figures.
6. **Reduced motion:** `prefers-reduced-motion` stops every animation and parks walkers at a resting spot. Keep it that way.
7. **Clip paths:** the figures share one hidden `<svg id="tr-defs">` that `mount()`/`ensureDefs()` adds to `<body>`. Don't remove it, and don't load the script twice.

## Adding a character later

- **From new art:** draw it in Figma with layers named `head`, `body`, `armB`, `armF`, `legL` and `legR`, then export the SVG with layer IDs. Add it to `tools/gen.py` (or `build_rig.py` for single-silhouette art like the originals) with its neck, hip, leg split and pivot points. Run the script to rebuild `rig.json`, then run `node tools/build.js`.
- **From settings:** copy an entry in the `NEW` list in `tools/gen.py` (head type, neck and hip heights, belly and shoulder widths, arm styles, color, scale), then rebuild the same way.

## Known limits

- Legs are one piece from hip to foot, so sitting shows the legs stretched straight out (no knee bend).
- On the widest figures (Amber, Mott, Tally) the body covers most of the chair.
- Thin seams can show where parts meet during big rotations. Art drawn as separate shapes per part (above) removes them.
