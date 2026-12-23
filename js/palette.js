/* Sand colours, their symbols and the bottle shapes. */
'use strict';

// Paul Tol's "muted" colour-blind safe scheme (https://sronpersonalpages.nl/~pault/)
// plus white and black, so that all 12 colours have different everyday names.
// Measured with tools/palette.py: every pair is at least 11 CIEDE2000 apart for normal
// vision and simulated protanopia, deuteranopia and tritanopia. Ordered so the first
// levels use the colours that are easiest to tell apart.
const PALETTE = [
  '#88ccee', // sky blue
  '#117733', // green
  '#ddcc77', // yellow sand
  '#aa4499', // purple
  '#ffffff', // white
  '#999933', // olive
  '#000000', // black
  '#44aa99', // teal
  '#cc6677', // rose
  '#cccccc', // grey (Tol: #dddddd, darkened to stay clear of white)
  '#332288', // indigo
  '#882255', // wine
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
