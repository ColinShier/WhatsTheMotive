// Regenerates the icon and splash sources in assets/ from vector definitions,
// then run: npx capacitor-assets generate
// Paths are resolved from the native/ project root.
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';

const TEAL = '#0F766E';
const BG   = '#F4F6F8';

// The brand mark is a white "W" — drawn as a stroked path rather than text so
// it renders identically without depending on a font being installed.
const wPath = (stroke, width) =>
  `<path d="M22,28 L36,72 L50,45 L64,72 L78,28" fill="none" stroke="${stroke}" ` +
  `stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

// Full-bleed icon. The mark is kept inside the middle ~60% so Android's
// adaptive-icon mask can crop to a circle without clipping it.
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" fill="${TEAL}"/>
  <g transform="translate(50 50) scale(0.62) translate(-50 -50)">${wPath('#FFFFFF', 11)}</g>
</svg>`;

// Android adaptive icon: foreground mark on a transparent field.
const iconForeground = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <g transform="translate(50 50) scale(0.42) translate(-50 -50)">${wPath('#FFFFFF', 11)}</g>
</svg>`;

const iconBackground = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" fill="${TEAL}"/>
</svg>`;

// Splash: app surface with the mark in a rounded teal tile, matching the nav.
const splash = (bg, tile) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" fill="${bg}"/>
  <rect x="38" y="38" width="24" height="24" rx="6.5" fill="${tile}"/>
  <g transform="translate(50 50) scale(0.16) translate(-50 -50)">${wPath('#FFFFFF', 11)}</g>
</svg>`;

const render = (svg, size, out) =>
  sharp(Buffer.from(svg), { density: 600 })
    .resize(size, size, { fit: 'fill' })
    .png()
    .toFile(out)
    .then(() => console.log(`  ${out}  ${size}x${size}`));

await render(icon,           1024, '../assets/icon.png');
await render(iconForeground, 1024, '../assets/icon-foreground.png');
await render(iconBackground, 1024, '../assets/icon-background.png');
await render(splash(BG,      TEAL), 2732, '../assets/splash.png');
await render(splash('#16233B', TEAL), 2732, '../assets/splash-dark.png');
