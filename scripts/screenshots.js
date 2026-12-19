// Takes the README screenshots and the 1280×800 store screenshots from the built extension.
// Run `npm run build` first, then `npm run screenshots`. Needs Playwright's Chromium.
const fs = require('fs');
const os = require('os');
const path = require('path');
const sharp = require('sharp');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const README_DIR = path.join(ROOT, 'docs/screenshots');
const STORE_DIR = path.join(ROOT, 'docs/store/screenshots');
const HOST = 'demo-gallery.example.com';
const SCALE = 2;

// Six landscapes in the Noir colours: a dark sky, a sun and two crisp hills in one of the
// extension's tints.
const SCENES = [
    // sky top, sky bottom, far hill, near hill, sun
    ['#0d0d0d', '#1c2410', '#3f7d0c', '#98fa33', '#98fa33'],
    ['#0d0d0d', '#1d1830', '#4b3d8f', '#b7a4ff', '#f2f2ef'],
    ['#0d0d0d', '#2a1520', '#8f3d5e', '#ff92b6', '#f4bd52'],
    ['#0d0d0d', '#2a2010', '#8a6420', '#f4bd52', '#f2f2ef'],
    ['#0d0d0d', '#10241d', '#2f7d63', '#7fe9c3', '#98fa33'],
    ['#0d0d0d', '#101e2a', '#2f5f86', '#8fcfff', '#ff92b6']
];

function sceneSvg([top, bottom, far, near, sun], index) {
    const farPath = index % 2
        ? 'M0 250 C 140 190 260 180 380 220 S 540 250 600 230 L600 400 L0 400 Z'
        : 'M0 240 C 110 210 250 200 360 225 S 520 260 600 220 L600 400 L0 400 Z';
    const nearPath = index % 2
        ? 'M0 320 C 160 250 300 240 420 280 S 560 320 600 300 L600 400 L0 400 Z'
        : 'M0 300 C 120 280 260 270 380 290 S 540 320 600 290 L600 400 L0 400 Z';
    return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400">
  <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>
  <rect width="600" height="400" fill="url(#s)"/>
  <circle cx="${index % 2 ? 450 : 140}" cy="120" r="44" fill="${sun}"/>
  <path d="${farPath}" fill="${far}"/>
  <path d="${nearPath}" fill="${near}"/>
</svg>`);
}

const galleryHtml = `<!doctype html><html><head><meta charset="utf-8"><title>Demo gallery</title>
<style>
  /* The demo site in the Noir colours, to match the extension. */
  body { margin: 0; font: 16px/1.4 Inter, system-ui, sans-serif; background: #0a0a0a; color: #f2f2ef; }
  header { padding: 22px 28px 6px; font-size: 26px; font-weight: 800; letter-spacing: -0.03em; }
  main { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; padding: 18px 28px 28px; }
  figure { margin: 0; background: #141414; border-radius: 20px; overflow: hidden; box-shadow: 0 0 0 1px rgba(255,255,255,.06); }
  img { display: block; width: 100%; aspect-ratio: 3 / 2; object-fit: cover; border-radius: 20px 20px 0 0; }
  figcaption { padding: 10px 14px 12px; color: #9a9a96; font-size: 14px; font-weight: 500; }
</style></head><body><header>Demo gallery</header><main>
${SCENES.map((_, i) => `<figure><img src="/img/${i + 1}.png" alt=""><figcaption>Photo ${i + 1}</figcaption></figure>`).join('\n')}
</main></body></html>`;

async function main() {
    if (!fs.existsSync(path.join(DIST, 'popup.html'))) throw new Error('Run npm run build first');
    fs.mkdirSync(README_DIR, { recursive: true });
    fs.mkdirSync(STORE_DIR, { recursive: true });
    const images = await Promise.all(SCENES.map((scene, i) => sharp(sceneSvg(scene, i)).png().toBuffer()));
    const bundled = fs.readFileSync(path.join(ROOT, 'assets/blocklist.txt'), 'utf8');

    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'fadeshade-shots-'));
    const context = await chromium.launchPersistentContext(profile, {
        channel: 'chromium',
        headless: true,
        locale: 'en-US',
        deviceScaleFactor: SCALE,
        args: [`--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`]
    });
    try {
        await context.route(new RegExp(`^https://${HOST.replace(/\./g, '\\.')}/`), route => {
            const url = new URL(route.request().url());
            const image = /^\/img\/(\d)\.png$/.exec(url.pathname);
            if (image) return route.fulfill({ contentType: 'image/png', body: images[Number(image[1]) - 1] });
            return route.fulfill({ contentType: 'text/html', body: galleryHtml });
        });
        await context.route(/^https:\/\/raw\.githubusercontent\.com\//, route => route.fulfill({ contentType: 'text/plain', body: bundled }));
        const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
        const id = new URL(worker.url()).host;
        const base = `chrome-extension://${id}`;

        // Allow it in private windows, as most users do, so Settings shows no reminder card.
        const extensions = await context.newPage();
        await extensions.goto('chrome://extensions/');
        await extensions.evaluate(() => new Promise(resolve => chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true }, resolve)));
        await extensions.evaluate(extId => new Promise(resolve => chrome.developerPrivate.updateExtensionConfiguration({ extensionId: extId, incognitoAccess: true }, resolve)), id);
        await extensions.close();
        // The extension reloads after that; wait until its pages answer again.
        const ext = await context.newPage();
        for (let attempt = 0; ; attempt += 1) {
            await new Promise(resolve => setTimeout(resolve, 500));
            try {
                await ext.goto(`${base}/options.html`);
                const ok = await ext.evaluate(() => new Promise(resolve => {
                    chrome.runtime.sendMessage({ action: 'GET_SETTINGS' }, response => resolve(Boolean(response && !chrome.runtime.lastError)));
                    setTimeout(() => resolve(false), 2000);
                }));
                if (ok) break;
            } catch (error) {
                if (attempt > 30) throw error;
            }
            if (attempt > 30) throw new Error('The extension did not come back after allowing private windows');
        }
        await ext.evaluate(async host => {
            await new Promise(resolve => chrome.runtime.sendMessage({ action: 'UPDATE_SETTINGS', settings: { blurEnabled: true, customDomains: [host] } }, resolve));
            const day = new Date();
            const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
            await chrome.storage.local.set({ stats: { removedTotal: 1284, removedToday: 7, day: key, since: Date.now() - 864e5 * 40 } });
            await chrome.storage.local.remove('welcome');
        }, HOST);

        // The gallery, as anyone sees it, and with Fadeshade on (a filtered site: every image blurred).
        const plain = await context.newPage();
        await plain.setViewportSize({ width: 1000, height: 600 });
        await plain.setContent(galleryHtml.replace(/src="\/img\/(\d)\.png"/g, (_, n) => `src="data:image/png;base64,${images[n - 1].toString('base64')}"`));
        await plain.screenshot({ path: path.join(README_DIR, 'blur-before.png') });
        await plain.close();
        const gallery = await context.newPage();
        await gallery.setViewportSize({ width: 1000, height: 600 });
        await gallery.goto(`https://${HOST}/`);
        await gallery.waitForFunction(() => [...document.images].every(img => getComputedStyle(img).filter.includes('blur')), null, { timeout: 15000 });
        await gallery.waitForTimeout(800);
        await gallery.screenshot({ path: path.join(README_DIR, 'blur-after.png') });

        // The popup, as if opened on the gallery tab.
        const popupPage = async (mobile, width) => {
            const page = await context.newPage();
            await page.addInitScript(([target, isMobile]) => {
                if (isMobile) Object.defineProperty(navigator, 'userAgentData', { get: () => ({ mobile: true }) });
                const query = chrome.tabs.query.bind(chrome.tabs);
                chrome.tabs.query = (info, callback) => {
                    if (!info || !info.active) return query(info, callback);
                    const tabs = [{ id: 1, url: target }];
                    if (callback) return callback(tabs);
                    return Promise.resolve(tabs);
                };
            }, [`https://${HOST}/`, mobile]);
            await page.setViewportSize({ width, height: 600 });
            await page.goto(`${base}/popup.html`);
            await page.getByText('Filter this site').waitFor();
            await page.waitForTimeout(1200);
            return page;
        };
        const popup = await popupPage(false, 360);
        await popup.screenshot({ path: path.join(README_DIR, 'popup.png'), fullPage: true });
        const mobile = await popupPage(true, 390);
        await mobile.screenshot({ path: path.join(README_DIR, 'popup-mobile.png'), fullPage: true });

        await ext.setViewportSize({ width: 900, height: 1400 });
        await ext.reload();
        await ext.getByText('Fadeshade').first().waitFor();
        await ext.waitForTimeout(1200);
        await ext.screenshot({ path: path.join(README_DIR, 'options.png') });

        // Store screenshots: a headline on the left, the extension on the right.
        const dataUrl = file => `data:image/png;base64,${fs.readFileSync(path.join(README_DIR, file)).toString('base64')}`;
        const icon = `data:image/png;base64,${fs.readFileSync(path.join(ROOT, 'assets/icon128.png')).toString('base64')}`;
        const slides = [
            ['1-history', 'Adult sites leave your history as you browse', 'Every visit is checked against an on-device list of about 75,000 adult domains, and matches are removed right away.', `<img class="popup" src="${dataUrl('popup.png')}">`],
            ['2-blur', 'NSFW images blurred on your device', 'A small model runs inside the browser. Pixels never leave your computer.', `<div class="pair"><img src="${dataUrl('blur-before.png')}"><img src="${dataUrl('blur-after.png')}"></div>`],
            ['3-panic', 'Panic: one click, nothing left on screen', 'Closes every filtered tab and cleans the last 24 hours of history. Alt+Shift+X works too.', `<img class="popup zoom" src="${dataUrl('popup.png')}">`],
            ['4-settings', 'Your sites, your rules', 'Filter sites in one click, keep exceptions, lock settings with a passcode, and check that everything works.', `<img class="wide" src="${dataUrl('options.png')}">`]
        ];
        const store = await context.newPage();
        await store.setViewportSize({ width: 1280, height: 800 });
        for (const [name, title, text, visual] of slides) {
            await store.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
              body { margin: 0; width: 1280px; height: 800px; overflow: hidden; display: flex; align-items: center; gap: 56px; padding: 0 72px; box-sizing: border-box;
                     background: radial-gradient(circle at 85% 20%, #26330f 0, #111 55%); color: #fff; font-family: Inter, system-ui, sans-serif; }
              .copy { flex: 0 0 420px; }
              .brand { display: flex; align-items: center; gap: 12px; font-size: 22px; font-weight: 600; margin-bottom: 40px; }
              .brand img { width: 44px; height: 44px; }
              h1 { font-size: 46px; line-height: 1.1; margin: 0 0 22px; letter-spacing: -0.02em; }
              h1 span { color: #98FA33; }
              p { font-size: 20px; line-height: 1.5; color: #c9cdd2; margin: 0; }
              .visual { flex: 1; display: flex; justify-content: center; align-items: center; height: 800px; }
              .popup { height: 700px; border-radius: 18px; box-shadow: 0 30px 80px rgba(0,0,0,.6); border: 1px solid #2a2d31; }
              .zoom { width: 560px; height: 440px; object-fit: cover; object-position: top; }
              .pair { display: grid; gap: 18px; width: 560px; }
              .pair img { width: 100%; border-radius: 22px; border: 1px solid rgba(255,255,255,.08); box-shadow: 0 20px 60px rgba(0,0,0,.6); }
              .wide { width: 660px; height: 680px; object-fit: cover; object-position: top; border-radius: 16px; box-shadow: 0 30px 80px rgba(0,0,0,.6); }
            </style></head><body>
              <div class="copy"><div class="brand"><img src="${icon}">Fadeshade</div>
                <h1>${title.replace(/^(\S+)/, '<span>$1</span>')}</h1><p>${text}</p></div>
              <div class="visual">${visual}</div>
            </body></html>`);
            await store.waitForTimeout(300);
            const file = path.join(STORE_DIR, `${name}.png`);
            await store.screenshot({ path: file });
            // The stores want exactly 1280×800.
            await sharp(file).resize(1280, 800).toFile(`${file}.tmp`);
            fs.renameSync(`${file}.tmp`, file);
            console.log(path.relative(ROOT, file));
        }

        // Edge promotional tiles: the name and one line, plus the popup on the large one.
        const tiles = [
            ['tile-small', 440, 280, `<div class="t"><img class="i" src="${icon}" style="width:84px;height:84px"><div class="n" style="font-size:40px">Fadeshade</div>
              <div class="l" style="font-size:18px">History cleaner &amp; NSFW blur</div></div>`],
            ['tile-large', 1400, 560, `<div class="row"><div><div class="b"><img class="i" src="${icon}" style="width:96px;height:96px"><div class="n" style="font-size:64px">Fadeshade</div></div>
              <div class="l" style="font-size:30px;margin-top:22px">Adult sites leave your history.<br><span>NSFW images blur on your device.</span></div></div>
              <img class="p" src="${dataUrl('popup.png')}"></div>`],
            // GitHub's social preview (Settings → Social preview), 1280×640.
            ['social-preview', 1280, 640, `<div class="row"><div><div class="b"><img class="i" src="${icon}" style="width:96px;height:96px"><div class="n" style="font-size:64px">Fadeshade</div></div>
              <div class="l" style="font-size:30px;margin-top:22px">Adult sites leave your history.<br><span>NSFW images blur on your device.</span></div>
              <div class="l" style="font-size:20px;margin-top:34px;color:#8b9096">Edge · Chrome · Firefox &nbsp;·&nbsp; open source</div></div>
              <img class="p" src="${dataUrl('popup.png')}"></div>`]
        ];
        for (const [name, width, height, body] of tiles) {
            await store.setViewportSize({ width, height });
            await store.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
              body { margin: 0; width: ${width}px; height: ${height}px; overflow: hidden; color: #fff; font-family: Inter, system-ui, sans-serif;
                     background: radial-gradient(circle at 85% 15%, #2c3d10 0, #111 60%); }
              .t { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; }
              .n { font-weight: 700; letter-spacing: -0.02em; }
              .l { color: #c9cdd2; } .l span { color: #98FA33; }
              .row { height: 100%; display: flex; align-items: center; justify-content: space-between; padding: 0 110px; box-sizing: border-box; }
              .b { display: flex; align-items: center; gap: 22px; }
              .p { width: 300px; align-self: flex-start; margin-top: 60px; border-radius: 18px; border: 1px solid #2a2d31; box-shadow: 0 30px 80px rgba(0,0,0,.6); }
            </style></head><body>${body}</body></html>`);
            await store.waitForTimeout(300);
            const file = path.join(STORE_DIR, `${name}.png`);
            await store.screenshot({ path: file });
            await sharp(file).resize(width, height).toFile(`${file}.tmp`);
            fs.renameSync(`${file}.tmp`, file);
            console.log(path.relative(ROOT, file));
        }
    } finally {
        await context.close();
        fs.rmSync(profile, { recursive: true, force: true });
    }
}

main().catch(error => {
    console.error(error);
    process.exit(1);
});
