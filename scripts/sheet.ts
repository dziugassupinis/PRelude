/** Puts pictures from shots/ side by side in shots/sheet.png: node scripts/sheet.ts name name ... */
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const names = process.argv.slice(2).map((name) => name.split('=')[0]!), columns = names.length > 1 ? 2 : 1, browser = await chromium.launch({ channel: 'chromium' }), page = await browser.newPage({ viewport: { width: 1800, height: 600 } });
await page.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${columns},1fr);gap:4px;background:#fff">${names.map((name) => `<img style="width:100%;display:block" src="data:image/png;base64,${readFileSync(`shots/${name}.png`).toString('base64')}">`).join('')}</body>`);
await page.waitForTimeout(200); await page.screenshot({ path: 'shots/sheet.png', fullPage: true }); await browser.close();
