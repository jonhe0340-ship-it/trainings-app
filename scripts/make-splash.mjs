// Erzeugt die Startbildschirme für das iPhone (hell und dunkel) und trägt sie in index.html ein.
// Aufruf: npm run splash   (braucht die Playwright-Browser: npx playwright install chromium)
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public/splash');

const ACCENT = '#0b7480';
const THEMES = {
  light: { bg: '#f2f3f5', text: '#1c1c1e', sub: '#6b6f76' },
  dark: { bg: '#000000', text: '#f5f5f7', sub: '#9a9ca3' },
};

/** iPhones im Hochformat: Breite × Höhe in Punkt, Pixeldichte. */
const DEVICES = [
  [440, 956, 3], // 16/17 Pro Max
  [420, 912, 3], // Air
  [402, 874, 3], // 16/17 Pro, 17
  [430, 932, 3], // 14 Pro Max, 15 Plus/Pro Max, 16 Plus
  [393, 852, 3], // 14 Pro, 15, 15 Pro, 16
  [428, 926, 3], // 12/13 Pro Max, 14 Plus
  [390, 844, 3], // 12, 13, 14, 16e
  [375, 812, 3], // X, XS, 11 Pro, 12/13 mini
  [414, 896, 3], // XS Max, 11 Pro Max
  [414, 896, 2], // XR, 11
  [414, 736, 3], // 8 Plus
  [375, 667, 2], // 8, SE 2./3. Gen.
  [320, 568, 2], // SE 1. Gen.
];

function page(theme) {
  const t = THEMES[theme];
  return `<!doctype html><html><body style="margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;background:${t.bg};font-family:-apple-system,'Segoe UI',system-ui,sans-serif">
    <svg viewBox="0 0 24 24" width="112" height="112" style="margin-top:-60px">
      <rect width="24" height="24" rx="5.3" fill="${ACCENT}"/>
      <g transform="translate(2.64 2.64) scale(0.78)">
        <path d="M8.2 7.4v9.2M15.8 7.4v9.2M5 10v4M19 10v4M8.2 12h7.6" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round"/>
      </g>
    </svg>
    <div style="font-size:26px;font-weight:700;letter-spacing:-0.3px;color:${t.text}">Training</div>
  </body></html>`;
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const links = [];
for (const [w, h, dpr] of DEVICES) {
  for (const theme of Object.keys(THEMES)) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
    const p = await ctx.newPage();
    await p.setContent(page(theme));
    const file = `${theme}-${w * dpr}x${h * dpr}.png`;
    await p.screenshot({ path: path.join(outDir, file) });
    await ctx.close();
    links.push(
      `    <link rel="apple-touch-startup-image" href="/splash/${file}" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait) and (prefers-color-scheme: ${theme})" />`,
    );
  }
}
await browser.close();

// Links in index.html zwischen den Markierungen ersetzen
const indexFile = path.join(root, 'index.html');
const html = readFileSync(indexFile, 'utf8');
const start = '    <!-- Startbildschirme (npm run splash) -->';
const end = '    <!-- /Startbildschirme -->';
const block = [start, ...links, end].join('\n');
const next = html.includes(start) ? html.replace(new RegExp(`${start}[\\s\\S]*?${end}`), block) : html.replace('  </head>', `${block}\n  </head>`);
writeFileSync(indexFile, next);
console.log(`${links.length} Startbildschirme erzeugt.`);
