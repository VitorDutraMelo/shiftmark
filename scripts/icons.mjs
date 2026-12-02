// Generates the PNG app icons and logo.svg from the brand mark: npm run icons
import { Resvg } from '@resvg/resvg-js';
import { readFileSync, writeFileSync } from 'node:fs';
const mark = readFileSync('public/icons/icon.svg', 'utf8');
const square = mark.replace('rx="14"', 'rx="0"');
const maskable = square.replace('translate(11 15.2) scale(.316)', 'translate(15.4 18.7) scale(.25)');
const out = (svg, size, file) => writeFileSync('public/icons/' + file, new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng());
out(mark, 192, 'icon-192.png'); out(mark, 512, 'icon-512.png'); out(mark, 1024, 'logo-1024.png'); out(mark, 32, 'favicon-32.png');
out(maskable, 512, 'maskable-512.png'); out(square, 180, 'apple-touch-icon.png');
const font = readFileSync('node_modules/@fontsource/inter/files/inter-latin-800-italic.woff2').toString('base64');
const g = mark.match(/<g[\s\S]*<\/g>/)[0].replace(/transform="[^"]*"/, '');
writeFileSync('public/logo.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 620 122"><style>@font-face{font-family:SM;src:url(data:font/woff2;base64,${font})}</style>${g}<text x="155" y="86" font-family="SM,Inter,Arial,sans-serif" font-weight="800" font-style="italic" font-size="90" letter-spacing="-3" fill="#0B1F3B">ShiftMark</text></svg>`);
