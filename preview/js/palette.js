/* Sand colours, their symbols and the bottle shapes. */
'use strict';

// Calm, colour-blind safe palette, chosen by measurement: every pair of colours stays at
// least 15.6 CIEDE2000 apart for normal vision AND simulated protanopia, deuteranopia
// and tritanopia (Machado 2009), with saturation capped for a calm look and every
// colour clearly visible on the dark background. Ordered so each level's colours are
// as distinct as possible: the first 3 are >= 37 apart, the first 4 >= 33.
const PALETTE = [
  '#882f07', // rust
  '#b8befe', // periwinkle
  '#dbb64c', // ochre
  '#4459a9', // denim
  '#b47308', // amber
  '#7d82d9', // lavender blue
  '#b5fbf5', // ice
  '#52b0ab', // teal
  '#6f5c51', // umber
  '#e5f3be', // pale lime
  '#a0a27e', // sage
  '#716f82', // dusk grey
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
