// Screenshot runner v5: staged demo scenes (?shot=cover|gather|craft|dawn)
// at the game's native 1024x576, waits for window.__shotReady.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const require = createRequire('/home/hatch/workspace/archive/makefun-davlermid-20261128/package.json');
const { chromium } = require('playwright');

const shots = [
  { name: '1-cover.jpg', shot: 'cover' },
  { name: '2-gather.jpg', shot: 'gather' },
  { name: '3-craft.jpg', shot: 'craft' },
  { name: '4-dawn.jpg', shot: 'dawn' },
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1024, height: 576 } });
page.on('console', (msg) => {
  if (msg.type() === 'error') console.log('CONSOLE ERROR:', msg.text());
});
page.on('pageerror', (err) => console.log('PAGE ERROR:', err.message));
mkdirSync('screenshots', { recursive: true });
for (const s of shots) {
  await page.goto(`http://localhost:8099/?shot=${s.shot}`, { waitUntil: 'load' });
  try {
    await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 20000 });
  } catch {
    console.log(`TIMEOUT waiting for __shotReady on ${s.shot}; shooting anyway`);
  }
  await page.waitForTimeout(300);
  await page.screenshot({ path: `screenshots/${s.name}`, type: 'jpeg', quality: 82 });
  console.log(`saved screenshots/${s.name}`);
}
await browser.close();
console.log('done');
