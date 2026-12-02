// Generates PNG app icons from the SVG logo: node scripts/icons.mjs
import { Resvg } from '@resvg/resvg-js';
import { readFileSync, writeFileSync } from 'node:fs';
const mark = readFileSync('public/icons/icon.svg', 'utf8');
const inner = mark.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
// App tile: lavender rounded background with the mark centred (pad = fraction of the canvas kept free)
const tile = (pad, rounded) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cdbdfb"/><stop offset="1" stop-color="#f6d9ef"/></linearGradient></defs>
  <rect width="64" height="64" rx="${rounded ? 14 : 0}" fill="url(#bg)"/>
  <circle cx="14" cy="50" r="2" fill="#fff" opacity=".7"/><circle cx="52" cy="12" r="1.5" fill="#fff" opacity=".8"/>
  <g transform="translate(${32 - 32 * (1 - pad)} ${32 - 32 * (1 - pad)}) scale(${1 - pad})">${inner}</g></svg>`;
const out = (svg, size, file) => writeFileSync(file, new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng());
out(tile(0.12, true), 192, 'public/icons/icon-192.png');
out(tile(0.12, true), 512, 'public/icons/icon-512.png');
out(tile(0.28, false), 512, 'public/icons/maskable-512.png');
out(tile(0.1, false), 180, 'public/icons/apple-touch-icon.png');
out(mark, 32, 'public/icons/favicon-32.png');
out(tile(0.12, true), 1024, 'public/icons/logo-1024.png');
console.log('icons written');
