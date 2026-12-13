// Rebuilds troupe.js, troupe.esm.js and the static SVG files from src/ and rig.json.
// Run from the package folder:  node tools/build.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rig = fs.readFileSync(path.join(root, 'rig.json'), 'utf8').trim();
const src = fs.readFileSync(path.join(root, 'src/troupe.src.js'), 'utf8').replace('__RIG__', rig);

fs.writeFileSync(path.join(root, 'troupe.js'),
  '/*! Troupe v1.0.0 | UMD build: <script src="troupe.js"> gives window.Troupe, require() gives the object. */\n' +
  '(function (root, factory) { if (typeof module === "object" && module.exports) module.exports = factory(); else root.Troupe = factory(); })(typeof self !== "undefined" ? self : this, function () {\n' +
  src + '\nreturn Troupe;\n});\n');
fs.writeFileSync(path.join(root, 'troupe.esm.js'),
  '/*! Troupe v1.0.0 | ES module build: import Troupe from "./troupe.esm.js" */\n' + src + '\nexport default Troupe;\n');

// A .mjs copy for the React app, with CommonJS tooling kept separate.
fs.copyFileSync(path.join(root, 'troupe.esm.js'), path.join(root, 'troupe.esm.mjs'));

// Static, design-tool-friendly SVGs: literal colours, clip paths inline, rest pose.
const Troupe = require(path.join(root, 'troupe.js'));
const defsFor = id => Troupe.defsMarkup().split('<clipPath').filter(s => s.includes(`id="tr-${id}-`)).map(s => '<clipPath' + s).join('');
for (const c of Troupe.characters) {
  let s = Troupe.figure(c.id, { activity: 'idle' })
    .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="' + c.w + '" height="262" ')
    .replace(/var\(--tr-body\)/g, c.color).replace(/var\(--tr-ink\)/g, c.ink);
  s = s.replace(/(<svg[^>]*>)/, `$1<defs>${defsFor(c.id)}</defs>`);
  fs.writeFileSync(path.join(root, 'svg/figures', `${c.id}.svg`), s + '\n');
}
const P = Troupe.propSvg, out = (n, s) => fs.writeFileSync(path.join(root, 'svg/props', n + '.svg'), s + '\n');
out('ladder', P.ladder());
Object.keys(Troupe.props.sit).forEach(k => out('chair-' + k, P.chair(k)));
Object.keys(Troupe.props.write).forEach(k => out('writing-' + k, P.pen(k)));
out('clipboard', P.clipboard());
console.log('built troupe.js, troupe.esm.js,', Troupe.characters.length, 'figure SVGs and prop SVGs');
