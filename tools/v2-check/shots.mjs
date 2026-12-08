#!/usr/bin/env node
// Screenshots of the app for every entry in the route tables, in night and in day.
//
//   node tools/v2-check/shots.mjs --slot 1 [--area home,me] [--only home,profile] [--theme night|day] [--out dir]
//   node tools/v2-check/shots.mjs --slot 1 --size 320x568 [--reduced-motion] --out dir    another screen
//   node tools/v2-check/shots.mjs --slot 1 --native     the mobile app in the browser (stack.sh native <slot>)
//
// --size is the screen held upright (default 390x844; landscape entries get it turned; 1000 wide or
// more is a desktop window with a mouse). --reduced-motion asks the app for less motion. Give such
// a run its own --out, or it overwrites the 390x844 shots the side-by-sides are made from.
// A page that is wider than its screen, or has something cut off at the screen's right edge, gets
// a warning.
//
// The route tables are routes/<area>.json (see README.md for the entry fields). --pending also shoots
// planned routes that have no way to be reached today. --base and --routes point it at another
// origin and another folder of tables.
// --native shoots routes-native/<area>.json at the slot's native port and signs in the way the mobile
// app keeps a session. Without --out it writes to out/slot-<n>/native, so the web app's shots of the
// same slot stay.
// Output: <out>/shots/<area>/<name>.<theme>.png and <out>/shots/manifest.json.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { HERE, TICK_MS, heldPage, launch, list, outRoot, parseArgs, parseSize, phoneContext, slotSettings, ticker, usage, watchNetwork } from './lib.mjs';

const LOAD_MS = 3000; // app time given to a page to load and finish its entrance animations
const STEP_MS = 600; // app time given after each step
const QUIET_CEILING_MS = 20000; // real time a page gets to stop loading before it is shot anyway

const { flags } = parseArgs();
if (flags.help) {
  console.log(usage(import.meta.url));
  process.exit(0);
}

const settings = slotSettings(flags.slot ?? 0);
const native = Boolean(flags.native);
const base = String(flags.base || (native ? settings.native_url : settings.web_url)).replace(/\/$/, '');
// The web app proxies /api to its backend; the mobile app is plain files and calls the backend itself
const api = native ? String(settings.backend_url || `http://127.0.0.1:${7900 + Number(settings.slot)}`) : base;
const routesDir = resolve(flags.routes || join(HERE, native ? 'routes-native' : 'routes'));
const themes = flags.theme && flags.theme !== 'both' ? list(flags.theme) : ['night', 'day'];
const only = list(flags.only);
const areas = list(flags.area);
const size = flags.size ? parseSize(flags.size) : null;
const reducedMotion = Boolean(flags['reduced-motion']);
const root = native && !flags.out ? join(outRoot(flags), 'native') : outRoot(flags);
const outDir = join(root, 'shots');
// The app's "now": the seed's day when the stack pinned one, otherwise the real moment the run started
const appNow = settings.seed_today ? new Date(`${settings.seed_today}T12:00:00`) : new Date();

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// --- route tables ---

function loadRoutes() {
  const entries = [];
  for (const file of readdirSync(routesDir).filter((f) => f.endsWith('.json')).sort()) {
    const area = basename(file, '.json');
    if (areas.length && !areas.includes(area)) continue;
    for (const entry of JSON.parse(readFileSync(join(routesDir, file), 'utf8'))) entries.push({ area, ...entry });
  }
  const wanted = only.length ? entries.filter((e) => only.includes(e.name)) : entries;
  const missing = only.filter((name) => !entries.some((e) => e.name === name));
  if (missing.length) throw new Error(`no route named ${missing.join(', ')} in ${routesDir}`);
  return wanted;
}

// --- signing in and looking things up ---

async function devLogin() {
  const response = await fetch(`${api}/api/auth/dev/login`, { method: 'POST' });
  if (!response.ok) throw new Error(`dev login at ${api} answered ${response.status}`);
  return response.json();
}

/** Fills {me}, {pod}, {player:Name}, {deck:Name}, {art:Deck name}, {event:Name}, {match:N} from the API. */
function makeResolver(session) {
  const cache = new Map();
  const get = (path) => {
    if (!session) throw new Error('placeholders need a signed-in session');
    if (!cache.has(path)) {
      cache.set(
        path,
        fetch(`${api}/api${path}`, { headers: { Authorization: `Bearer ${session.access_token}` } }).then((r) => {
          if (!r.ok) throw new Error(`GET /api${path} answered ${r.status}`);
          return r.json();
        }),
      );
    }
    return cache.get(path);
  };
  const named = (items, name, what) => {
    const found = items.find((item) => item.name === name);
    if (!found) throw new Error(`no ${what} named "${name}"`);
    return found;
  };
  const pod = async () => (await get('/auth/me')).current_pod_id;
  const lookup = {
    me: async () => session.player.id,
    pod,
    player: async (name) => named(await get('/players/'), name, 'player').id,
    deck: async (name) => named(await get('/decks/'), name, 'deck').id,
    art: async (name) => named(await get('/decks/'), name, 'deck').commander_image_url,
    event: async (name) => named(await get(`/events/pod/${await pod()}`), name, 'event').id,
    match: async (n) => {
      const matches = await get('/matches/recent?limit=50');
      const match = matches[Number(n || 1) - 1];
      if (!match) throw new Error(`no match number ${n}`);
      return match.id;
    },
  };
  const PLACEHOLDER = /\{(me|pod|player|deck|art|event|match)(?::([^}]*))?\}/g;
  return async function fill(value) {
    if (typeof value === 'string') {
      let filled = value;
      for (const [whole, kind, arg] of value.matchAll(PLACEHOLDER)) {
        filled = filled.replace(whole, await lookup[kind](arg));
      }
      return filled;
    }
    if (Array.isArray(value)) return Promise.all(value.map(fill));
    if (value && typeof value === 'object') {
      return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([k, v]) => [k, await fill(v)])));
    }
    return value;
  };
}

// --- one page ---

/** A control or any element by its words, a CSS selector, or a role and name. */
function find(page, what) {
  // The mobile app keeps the screens under the one on top in the page, hidden. Its steps mean what can be seen.
  const seen = (locator) => (native ? locator.filter({ visible: true }) : locator);
  if (what && typeof what === 'object') {
    const nth = what.nth ?? 0;
    const exact = what.exact ?? true;
    if (what.selector) return seen(page.locator(what.selector)).nth(nth);
    if (what.role) return seen(page.getByRole(what.role, { name: what.name, exact })).nth(nth);
    return seen(byWords(page, what.text, exact)).nth(nth);
  }
  return seen(byWords(page, what)).first();
}

function byWords(page, words, exact = true) {
  const named = (role) => page.getByRole(role, { name: words, exact });
  return named('button').or(named('link')).or(named('tab')).or(named('menuitem')).or(page.getByText(words, { exact }));
}

const SCROLL = (amount) => {
  const candidates = [document.scrollingElement, ...document.querySelectorAll('*')].filter(
    (el) =>
      el &&
      el.scrollHeight - el.clientHeight > 4 &&
      (el === document.scrollingElement || /auto|scroll/.test(getComputedStyle(el).overflowY)),
  );
  const scroller = candidates.sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
  if (!scroller) return null;
  if (amount === 'bottom') scroller.scrollTop = scroller.scrollHeight;
  else if (amount === 'top') scroller.scrollTop = 0;
  else if (typeof amount === 'number') scroller.scrollTop += amount;
  return {
    isDocument: scroller === document.scrollingElement,
    overflow: scroller.scrollHeight - scroller.clientHeight,
  };
};

async function shoot(browser, entry, theme, session, fill) {
  const warnings = [];
  const context = await phoneContext(browser, { landscape: entry.landscape, theme, size, reducedMotion });
  try {
    // The session, stored the way each app stores it. Web: services/auth.ts, contexts/AuthContext.tsx.
    // Mobile: src/lib/auth/session.ts keeps both tokens in SecureStore, which in the browser is
    // localStorage under the same keys (src/lib/auth/secureStore.web.ts). It has no guest flag:
    // a guest is nobody signed in, and Quick Play opens for them at /tracker?mode=quick.
    const who = entry.as ?? 'player';
    const storage = { 'podpal.theme': theme };
    if (!native) storage['pwa-install-dismissed'] = 'true';
    if (who === 'player') {
      if (!session) throw new Error('this entry needs the dev login');
      if (native) {
        storage['podpal.access_token'] = session.access_token;
        storage['podpal.refresh_token'] = session.refresh_token;
      } else {
        storage.mtg_auth_token = session.access_token;
        if (session.refresh_token) storage.mtg_refresh_token = session.refresh_token;
      }
    } else if (who === 'guest' && !native) {
      storage.mtg_guest_mode = 'true';
    }
    for (const [key, value] of Object.entries((await fill(entry.storage)) ?? {})) {
      storage[key] = typeof value === 'string' ? value : JSON.stringify(value);
    }
    await context.addInitScript((items) => {
      if (sessionStorage.getItem('v2-check')) return; // once per tab, so the app's own changes survive a reload
      sessionStorage.setItem('v2-check', '1');
      for (const [key, value] of Object.entries(items)) localStorage.setItem(key, value);
    }, storage);

    const page = await heldPage(context, appNow);
    const viewport = page.viewportSize();
    const network = watchNetwork(page);
    page.on('pageerror', (error) => warnings.push(`page error: ${error.message.split('\n')[0]}`));

    for (const [pattern, answer] of Object.entries(entry.mock ?? {})) {
      await context.route(pattern, async (route) => {
        if (answer === 'hold') return network.forget(route.request()); // never answered
        return route.fulfill({ status: answer.status ?? 200, json: await fill(answer.json) });
      });
    }

    const advance = ticker(page, network, { settle: entry.at === undefined });
    const loaded = async () => {
      if (!(await network.quiet())) warnings.push(`still loading: ${network.pending().slice(0, 3).join(', ')}`);
      const ready = page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(
          [...document.images].map((img) =>
            img.complete || img.loading === 'lazy'
              ? null
              : new Promise((done) => ['load', 'error'].forEach((type) => img.addEventListener(type, done, { once: true }))),
          ),
        );
        return [...document.images].filter((img) => img.complete && img.naturalWidth === 0 && img.currentSrc).map((img) => img.currentSrc);
      });
      const broken = await Promise.race([ready, sleep(QUIET_CEILING_MS).then(() => null)]);
      if (broken === null) warnings.push('fonts or images never finished loading');
      else if (broken.length) warnings.push(`broken images: ${[...new Set(broken)].slice(0, 3).join(', ')}`);
    };
    /** Keep the app's clock moving until the thing shows up. */
    const appears = async (locator, what) => {
      const started = Date.now();
      while (!(await locator.isVisible())) {
        if (Date.now() - started > QUIET_CEILING_MS) throw new Error(`never appeared: ${JSON.stringify(what)}`);
        await advance(TICK_MS);
      }
    };

    /**
     * The mobile app draws nothing until SQLite and Skia have loaded (src/lib/entry.web.ts), and that
     * wait makes no requests to watch. Its first element under #root says the app has begun.
     */
    const begun = async () => {
      if (native) await appears(page.locator('#root > *').first(), 'the app');
    };

    const path = await fill(entry.path);
    if (entry.via) {
      // Arrive the way a person does: open the app somewhere else, then move to the page inside it
      await page.goto(base + (await fill(entry.via)), { waitUntil: 'domcontentloaded' });
      await begun();
      await advance(LOAD_MS);
      await loaded();
      await page.evaluate((to) => {
        history.pushState({}, '', to);
        dispatchEvent(new PopStateEvent('popstate', { state: null }));
      }, path);
    } else {
      await page.goto(base + path, { waitUntil: 'domcontentloaded' });
      await begun();
    }
    await advance(entry.at ?? LOAD_MS);
    await loaded();

    for (const raw of entry.steps ?? []) {
      const step = await fill(raw);
      if ('click' in step) {
        const target = find(page, step.click);
        await appears(target, step.click);
        await target.click({ timeout: 8000 });
      } else if ('type' in step) {
        const field = step.into ? find(page, step.into) : page.locator('input:visible, textarea:visible').first();
        await appears(field, step.into ?? 'a field');
        await field.fill(step.type);
      } else if ('wait' in step) {
        if (typeof step.wait === 'number') {
          // That long on the app clock and on the wall clock: workers and the compositor only know the second
          const started = Date.now();
          await advance(step.wait);
          await sleep(Math.max(0, step.wait - (Date.now() - started)));
          await advance(TICK_MS);
        } else {
          await appears(find(page, step.wait), step.wait);
        }
        continue;
      } else if ('scroll' in step) {
        if (typeof step.scroll === 'number' || step.scroll === 'bottom' || step.scroll === 'top') await page.evaluate(SCROLL, step.scroll);
        else await find(page, step.scroll).scrollIntoViewIfNeeded();
      } else {
        throw new Error(`unknown step ${JSON.stringify(raw)}`);
      }
      await advance(STEP_MS);
      await loaded();
    }

    // Wider than the screen, or something cut off at its right edge
    const spill = await page.evaluate(() => {
      const screen = document.documentElement.clientWidth;
      const scrollsSideways = (el) => {
        for (let up = el.parentElement; up; up = up.parentElement) {
          const style = getComputedStyle(up);
          if (/(auto|scroll|hidden|clip)/.test(style.overflowX) && up.scrollWidth > up.clientWidth + 1) return true;
          if (style.position === 'fixed') break;
        }
        return false;
      };
      const cut = [];
      for (const el of document.querySelectorAll('button, a, input, select, textarea, h1, h2, h3, p, span, img')) {
        const box = el.getBoundingClientRect();
        if (box.width === 0 || box.height === 0 || box.left >= screen || box.right <= screen + 1) continue;
        const style = getComputedStyle(el);
        if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0 || scrollsSideways(el)) continue;
        cut.push((el.textContent || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 30));
      }
      return { wider: document.documentElement.scrollWidth - screen, cut: [...new Set(cut)].slice(0, 4) };
    });
    if (spill.wider > 1) warnings.push(`wider than the screen by ${spill.wider}px`);
    if (spill.cut.length) warnings.push(`cut off at the right edge: ${spill.cut.join(' | ')}`);

    const file = join(outDir, entry.area, `${entry.name}.${theme}.png`);
    mkdirSync(join(outDir, entry.area), { recursive: true });
    const options = { path: file, caret: 'hide', animations: entry.at === undefined ? 'disabled' : 'allow' };
    if (entry.at !== undefined) {
      // Asked for a moment rather than the settled state: hold every animation at that moment
      await page.evaluate((at) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = at; }), entry.at);
    }
    if (entry.full) {
      // The whole scroll: the document's own, or an inner scroller given the room to show everything
      const scroller = await page.evaluate(SCROLL, 'bottom');
      await advance(TICK_MS);
      await loaded();
      await page.evaluate(SCROLL, 'top');
      if (scroller && !scroller.isDocument) {
        await page.setViewportSize({ width: viewport.width, height: viewport.height + scroller.overflow });
      } else {
        options.fullPage = true;
      }
      await advance(TICK_MS);
      await loaded();
    }
    if (entry.element) {
      // Just that element, as much of it as the screen shows
      const element = page.locator(entry.element).first();
      if (await element.isVisible()) {
        await element.scrollIntoViewIfNeeded();
        const box = await element.boundingBox();
        const x = Math.max(0, box.x);
        const y = Math.max(0, box.y);
        options.clip = { x, y, width: Math.min(viewport.width, box.x + box.width) - x, height: Math.min(viewport.height, box.y + box.height) - y };
      } else {
        warnings.push(`no element ${entry.element}; shot the whole page`);
      }
    }
    await page.screenshot(options);
    return { file, path, warnings };
  } finally {
    await context.close();
  }
}

// --- the run ---

const entries = loadRoutes();
// The dev login signs entries in as the player, and is also who looks up what a placeholder stands
// for: a guest's or a signed-out entry can use {match:1} or {event:Fall Brawl} too
const needsLogin = entries.some((entry) => (entry.as ?? 'player') === 'player' || /\{(me|pod|player|deck|art|event|match)[:}]/.test(JSON.stringify(entry)));
const session = needsLogin ? await devLogin() : null;
const fill = makeResolver(session);
const browser = await launch();
const manifest = { base, slot: settings.slot, today: appNow.toISOString(), routes: routesDir, shots: [] };
const manifestFile = join(outDir, 'manifest.json');
let failed = 0;

for (const listed of entries) {
  // A planned route that isn't built yet is shot the way the screen is reached today, when the entry says how
  const { steps, via, mock, storage, ...common } = listed;
  const usable = listed.pending && listed.today ? { ...common, ...listed.today } : listed;
  if (listed.pending && !listed.today && !only.includes(listed.name) && !flags.pending) {
    console.log(`skip  ${listed.area}/${listed.name}  pending: ${listed.path}`);
    manifest.shots.push({ area: listed.area, name: listed.name, pending: true, planned: listed.path, skipped: true });
    continue;
  }
  for (const theme of themes) {
    const record = {
      area: listed.area,
      name: listed.name,
      theme,
      landscape: Boolean(usable.landscape),
      full: Boolean(usable.full),
      ...(listed.pending ? { pending: true, planned: listed.path } : {}),
    };
    try {
      const shot = await shoot(browser, usable, theme, session, fill);
      Object.assign(record, { file: relative(root, shot.file), path: shot.path, warnings: shot.warnings });
      console.log(`ok    ${record.file}  ${shot.path}${listed.pending ? '  (today\'s way; planned ' + listed.path + ')' : ''}`);
      for (const warning of shot.warnings) console.log(`      ! ${warning}`);
    } catch (error) {
      failed += 1;
      record.error = error.message.split('\n')[0];
      console.log(`FAIL  ${listed.area}/${listed.name}.${theme}  ${record.error}`);
    }
    manifest.shots.push(record);
  }
}

await browser.close();
// A run of part of the tables keeps what earlier runs shot of the rest
const earlier = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')).shots : [];
const redone = (old) =>
  manifest.shots.some((now) => now.area === old.area && now.name === old.name && (now.skipped || old.skipped || now.theme === old.theme));
manifest.shots.unshift(...earlier.filter((old) => !redone(old)));
mkdirSync(outDir, { recursive: true });
writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 1)}\n`);
console.log(`${manifest.shots.filter((s) => s.file).length} shots in ${outDir}${failed ? `, ${failed} failed` : ''}`);
process.exit(failed ? 1 : 0);
