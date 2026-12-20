// Erzeugt die PNG-App-Icons aus einer SVG-Vorlage (einmalig; Ergebnis liegt in public/).
// Aufruf: npm run icons   (braucht die Playwright-Browser: npx playwright install chromium)
import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ACCENT = '#0b7480';
const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');

/** Hantel im 24er-Raster; `scale` = Anteil der Fläche, `radius` = Eckenradius in Prozent. */
function svg({ scale, radius }) {
  const offset = (24 - 24 * scale) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="100%" height="100%">
    <rect width="24" height="24" rx="${(24 * radius) / 100}" fill="${ACCENT}"/>
    <g transform="translate(${offset} ${offset}) scale(${scale})">
      <path d="M8.2 7.4v9.2M15.8 7.4v9.2M5 10v4M19 10v4M8.2 12h7.6" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round"/>
    </g>
  </svg>`;
}

const icons = [
  // iOS rundet die Ecken selbst ab: volle Fläche ohne Transparenz.
  { file: 'apple-touch-icon.png', size: 180, scale: 0.78, radius: 0 },
  { file: 'pwa-192.png', size: 192, scale: 0.78, radius: 22 },
  { file: 'pwa-512.png', size: 512, scale: 0.78, radius: 22 },
  // Maskierbar: Motiv in der inneren sicheren Zone (80 %).
  { file: 'maskable-512.png', size: 512, scale: 0.6, radius: 0 },
];

const browser = await chromium.launch();
try {
  for (const icon of icons) {
    const page = await browser.newPage({ viewport: { width: icon.size, height: icon.size } });
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg(icon)}</body></html>`);
    await page.screenshot({ path: path.join(out, icon.file), omitBackground: true });
    await page.close();
    console.log(`✓ ${icon.file}`);
  }
} finally {
  await browser.close();
}
