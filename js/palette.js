/* Sand colours, their symbols and the bottle shapes. */
'use strict';

// Bold, colour-blind friendly colours: the 11 basic colour names plus turquoise, so no
// two share an everyday name. Chosen by measurement and by player
// feedback, with extra space between black, grey and brown. Every pair is at least 13.8
// CIEDE2000 apart for normal vision and simulated protanopia, deuteranopia and tritanopia
// (tools/palette.py). Ordered so the first levels use the easiest colours to tell apart.
const PALETTE = [
  '#d72907', // red
  '#ffffff', // white
  '#4f79fc', // blue
  '#6b6b6b', // grey
  '#ed9821', // orange
  '#4c0787', // purple
  '#3ed4df', // turquoise
  '#2e985e', // green
  '#f03aa4', // pink
  '#f9ed23', // yellow
  '#652805', // brown
  '#000000', // black
];
// Optional symbols drawn on each layer (menu → Colour-blind symbols).
const SYMBOLS = ['circle', 'triangle', 'square', 'diamond', 'plus', 'ring', 'star', 'cross', 'hex', 'dots', 'chevron', 'bar'];

// Sand-art bottle shapes. f(t) = half-width (fraction of max) of the body from
// bottom (t=0) to top (t=1); neck = neck width as a fraction of the bottle width.
const SHAPES = {
  tube:      { neck: 0.66, f: () => 0.82 },
  flask:     { neck: 0.5,  f: t => 1 - 0.45 * t * t },
  urn:       { neck: 0.52, f: t => 0.78 + 0.22 * Math.sin(t * Math.PI * 2 - Math.PI / 2) },
  hourglass: { neck: 0.56, f: t => 0.64 + 0.36 * Math.abs(Math.cos(Math.PI * t)) },
  onion:     { neck: 0.46, f: t => Math.max(0.55, 0.6 + 0.4 * Math.sin(Math.PI * Math.min(1, t * 1.25))) },
  gourd:     { neck: 0.5,  f: t => 0.79 + 0.21 * Math.cos(t * Math.PI * 3) },
};
const SHAPE_NAMES = Object.keys(SHAPES);
function shapeFor(level) {
  const r = mulberry32(level * 131 + 5)();
  let i = Math.floor(r * SHAPE_NAMES.length);
  if (level > 1 && i === Math.floor(mulberry32((level - 1) * 131 + 5)() * SHAPE_NAMES.length)) i = (i + 1) % SHAPE_NAMES.length;
  return SHAPE_NAMES[i];
}
