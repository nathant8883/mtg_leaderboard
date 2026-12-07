#!/usr/bin/env node
// Screenshots of the Android app on the podpal-v2 emulator for every entry in the native route tables, night and day.
//
//   node tools/v2-check/android/shots.mjs --slot 1 [--area home,me] [--only home,profile] [--theme night|day] [--pending]
//                                         [--apk file] [--no-install] [--api http://127.0.0.1:7901] [--routes dir] [--out dir]
//
// Needs the emulator up (emulator.sh up), the slot's stack up (stack.sh up <slot>) and an APK built for that
// slot (build.sh --slot <slot>). It installs the APK, signs in with the app's own dev login button, then for
// each entry of android/routes/<area>.json opens the route through the podpal:// scheme, does the entry's
// steps, waits for the screen to stop changing and saves a screencap. See README.md for the entry fields.
// An APK built with build.sh --mock talks to mock-proxy.mjs, which this starts and stops: entries with "api"
// (faked API answers) need it and are skipped, with a line saying so, when the APK talks to the backend itself.
// Output: <out>/android/shots/<area>/<name>.<theme>.png and <out>/android/shots/manifest.json.
// An entry that fails leaves <name>.<theme>.failed.png, the screen as it was at that moment. Exits 1 if any did.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO, list, outRoot, parseArgs, slotSettings, usage } from '../lib.mjs';
import * as device from './device.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
// The words on the app's dev login button, first match wins. Change them here if the sign-in screen renames it.
const SIGN_IN = ['Dev Login', 'Dev login'];
// What the app shows for a link it has no screen for (expo-router's own page). Add the app's words if it gets a page of its own.
const NO_ROUTE = ['Unmatched Route'];

const { flags } = parseArgs();
if (flags.help) {
  console.log(usage(import.meta.url));
  process.exit(0);
}

const slot = flags.slot ?? 0;
const settings = slotSettings(slot);
const api = String(flags.api || settings.backend_url || `http://127.0.0.1:${7900 + Number(slot)}`).replace(/\/$/, '');
const routesDir = resolve(flags.routes || join(HERE, 'routes'));
const themes = flags.theme && flags.theme !== 'both' ? list(flags.theme) : ['night', 'day'];
const only = list(flags.only);
const areas = list(flags.area);
const root = join(outRoot(flags), 'android');
const outDir = join(root, 'shots');
const apk = resolve(flags.apk || join(device.BUILD_ROOT, 'apk', `${basename(REPO)}-debug.apk`));

// --- route tables ---

function loadRoutes() {
  const entries = [];
  for (const file of readdirSync(routesDir).filter((f) => f.endsWith('.json')).sort()) {
    const area = basename(file, '.json');
    if (areas.length && !areas.includes(area)) continue;
    for (const entry of JSON.parse(readFileSync(join(routesDir, file), 'utf8'))) entries.push({ area, ...entry });
  }
  const missing = only.filter((name) => !entries.some((e) => e.name === name));
  if (missing.length) throw new Error(`no route named ${missing.join(', ')} in ${routesDir}`);
  // A pending entry is a screen the app doesn't have yet: shot only when it is named or --pending is given
  const wanted = only.length ? entries.filter((e) => only.includes(e.name)) : entries.filter((e) => !e.pending || flags.pending);
  // Signed-in entries first, so a run signs in once per theme; then the ones with faked answers, which each
  // start from a cleared app; then the signed-out ones
  const signedIn = (e) => (e.as ?? 'player') === 'player';
  return [
    ...wanted.filter((e) => signedIn(e) && !e.api),
    ...wanted.filter((e) => signedIn(e) && e.api),
    ...wanted.filter((e) => !signedIn(e)),
  ];
}

// --- looking things up, as the dev login's player, straight from the slot's backend ---

async function devLogin() {
  const response = await fetch(`${api}/api/auth/dev/login`, { method: 'POST' }).catch((error) => {
    throw new Error(`no backend at ${api} (${error.cause?.code ?? error.message}); is the slot's stack up?`);
  });
  if (!response.ok) throw new Error(`dev login at ${api} answered ${response.status}`);
  return response.json();
}

/** Fills {me}, {pod}, {player:Name}, {deck:Name}, {art:Deck name}, {event:Name}, {match:N} from the API. */
function makeResolver(login) {
  const cache = new Map();
  const get = (path) => {
    if (!cache.has(path)) {
      cache.set(
        path,
        fetch(`${api}/api${path}`, { headers: { Authorization: `Bearer ${login.access_token}` } }).then((r) => {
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
    me: async () => login.player.id,
    pod,
    player: async (name) => named(await get('/players/'), name, 'player').id,
    deck: async (name) => named(await get('/decks/'), name, 'deck').id,
    art: async (name) => named(await get('/decks/'), name, 'deck').commander_image_url,
    event: async (name) => named(await get(`/events/pod/${await pod()}`), name, 'event').id,
    match: async (n) => {
      const match = (await get('/matches/recent?limit=50'))[Number(n || 1) - 1];
      if (!match) throw new Error(`no match number ${n}`);
      return match.id;
    },
  };
  const PLACEHOLDER = /\{(me|pod|player|deck|art|event|match)(?::([^}]*))?\}/g;
  return async function fill(value) {
    if (typeof value === 'string') {
      let filled = value;
      for (const [whole, kind, arg] of value.matchAll(PLACEHOLDER)) filled = filled.replace(whole, await lookup[kind](arg));
      return filled;
    }
    if (Array.isArray(value)) return Promise.all(value.map(fill));
    if (value && typeof value === 'object') {
      return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([k, v]) => [k, await fill(v)])));
    }
    return value;
  };
}

// --- faked API answers: mock-proxy.mjs between the app and the backend, when the APK was built to talk to it ---

let proxy = null; // { url, child } while it runs
let rulesSet = false;

async function startProxy(port) {
  const url = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [join(HERE, 'mock-proxy.mjs'), '--slot', String(slot), '--port', String(port), '--backend', api], {
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  let exited = false;
  child.on('exit', () => {
    exited = true;
  });
  for (const started = Date.now(); ; ) {
    if (exited) throw new Error(`mock-proxy.mjs would not start on port ${port}`);
    if (await fetch(`${url}/__mock`).then((r) => r.ok, () => false)) break;
    if (Date.now() - started > 10000) throw new Error(`mock-proxy.mjs did not answer on port ${port}`);
    await device.sleep(200);
  }
  proxy = { url, child };
}

async function setRules(rules) {
  if (!proxy || (!rules && !rulesSet)) return;
  const response = await fetch(`${proxy.url}/__mock`, rules ? { method: 'PUT', body: JSON.stringify(rules) } : { method: 'DELETE' });
  if (!response.ok) throw new Error(`mock-proxy answered ${response.status}`);
  rulesSet = Boolean(rules);
}

// --- the session on the device ---

// 'player', 'nobody', or null when it is not known (a new theme, or an entry that failed part-way)
let session = null;

/** Nothing signed in can be shot without it, so the run ends here instead of failing every entry in turn. */
class SignInError extends Error {}
/** An entry this run cannot take, which is not a failure of the app. */
class Skip extends Error {}

async function signIn({ clear = true } = {}) {
  if (clear) device.clearApp();
  device.launchApp();
  const started = Date.now();
  let found = null;
  let problem = null;
  while (!found) {
    try {
      const all = device.nodes();
      const words = SIGN_IN.find((candidate) => device.match(all, candidate).length);
      if (words) found = { words, node: device.match(all, words)[0] };
    } catch (error) {
      problem = error;
    }
    if (!found) {
      if (Date.now() - started > 30000) {
        throw new SignInError(
          `no dev login button (${SIGN_IN.join(' / ')}) on the sign-in screen${problem ? `: ${problem.message}` : ''}. ` +
            'Was the APK built by build.sh (EXPO_PUBLIC_DEV_LOGIN=1)? If the button was renamed, add its words to SIGN_IN in shots.mjs.',
        );
      }
      await device.sleep(400);
    }
  }
  device.tap(found.node.x, found.node.y);
  try {
    await device.gone(found.words);
  } catch {
    throw new SignInError(
      `"${found.words}" did not get past the sign-in screen. The APK talks to ${built?.api_url ?? 'the origin it was built for'}; ` +
        `the slot's backend is ${api}. Is the stack up, and was the APK built for it (build.sh --slot ${slot})?`,
    );
  }
  await device.settle();
  if (clear) session = 'player';
}

function signOut() {
  device.clearApp();
  session = 'nobody';
}

// --- one screen ---

/** A point from a step: words on screen, or { x, y } as fractions of the screen as it is turned now. */
async function point(what, frame) {
  if (what && typeof what === 'object' && 'x' in what) {
    const { width, height } = device.pngSize(frame ?? device.screencap());
    return { x: what.x * width, y: what.y * height };
  }
  return device.appears(what);
}

async function scroll(amount, dp) {
  const { width, height } = device.pngSize(device.screencap());
  const x = width / 2;
  const drag = (pixels) => device.swipe(x, height * 0.7, x, height * 0.7 - pixels, 600);
  if (typeof amount === 'number') {
    for (let left = amount * dp; left > 0; left -= height * 0.5) drag(Math.min(left, height * 0.5));
  } else if (amount === 'bottom' || amount === 'top') {
    for (let i = 0; i < 12; i += 1) {
      const before = device.screencap();
      if (amount === 'bottom') drag(height * 0.5);
      else device.swipe(x, height * 0.3, x, height * 0.8, 600);
      await device.sleep(500);
      if (device.screencap().equals(before)) break;
    }
  } else {
    // until the words are on screen
    for (let i = 0; i < 12; i += 1) {
      if (device.match(device.nodes(), amount).some((node) => node.y > height * 0.12 && node.y < height * 0.88)) return;
      drag(height * 0.35);
      await device.sleep(500);
    }
    throw new Error(`scrolled without finding ${JSON.stringify(amount)}`);
  }
}

async function shoot(entry, theme, fill) {
  const warnings = [];
  const who = entry.as ?? 'player';
  if (entry.api) {
    // Faked answers from the first request on: what the app keeps for offline is then the faked data too.
    // Signing in happens under them, and the entry after this one starts from a cleared app again.
    if (!proxy) throw new Skip('needs faked API answers: build the APK with build.sh --mock');
    device.clearApp();
    await setRules(await fill(entry.api));
    if (who === 'player') await signIn({ clear: false });
    session = null;
  } else {
    await setRules(null);
    if (who === 'player' && session !== 'player') await signIn();
    if (who !== 'player' && session !== 'nobody') signOut();
  }

  // Waits for the screen to stop changing. A screen that never does (a blinking cursor, a spinner that
  // stays) says so with "settle": that many milliseconds are waited instead.
  const rest = async (first) => {
    if (typeof entry.settle !== 'number') return device.settle({ first });
    await device.sleep(entry.settle);
    return { frame: device.screencap(), settled: true };
  };
  const open = (to) => (to === '/' ? device.launchApp() : device.openLink(to));
  const noRoute = () => {
    try {
      const all = device.nodes();
      return NO_ROUTE.some((words) => device.match(all, words).length);
    } catch {
      return false; // a screen that will not hold still is a screen of the app's
    }
  };

  // "still": the screen as it is with Android's "Remove animations" on
  device.setStill(Boolean(entry.still));

  // "path" is where the screen is, or a list of places to try: the first one the app has a screen for is used
  const candidates = [await fill(entry.path)].flat();
  let path = null;
  let shot = null;
  for (const candidate of candidates) {
    // Arrive the way a person does: the app open on its first screen, then the route on top of it.
    // "via": null opens the route as the app's first screen instead.
    const via = entry.via === undefined ? (candidate === '/' ? null : '/') : await fill(entry.via);
    device.stopApp();
    open(via ?? candidate);
    if (!(await device.drawn())) warnings.push('the app had drawn no words 30 seconds after it was opened');
    if (via) device.openLink(candidate);
    shot = await rest(700);
    if (!noRoute()) {
      path = candidate;
      break;
    }
  }
  if (path === null) throw new Error(`the app has no screen at ${candidates.join(' or ')}`);

  const dp = device.density();
  for (const raw of entry.steps ?? []) {
    const step = await fill(raw);
    const target = step.tap ?? step.click;
    if (target !== undefined) {
      const at = await point(target, shot.frame);
      await device.taps(at.x, at.y, step.times ?? 1, step.every);
    } else if ('hold' in step) {
      const at = await point(step.hold, shot.frame);
      device.hold(at.x, at.y, step.ms ?? 800);
    } else if ('type' in step) {
      if (step.into) {
        const at = await point(step.into, shot.frame);
        device.tap(at.x, at.y);
        await device.sleep(400);
      }
      device.type(step.type);
    } else if ('wait' in step) {
      if (typeof step.wait === 'number') await device.sleep(step.wait);
      else await device.allAppear([step.wait].flat());
    } else if ('scroll' in step) {
      await scroll(step.scroll, dp);
    } else if ('swipe' in step) {
      const from = await point(step.swipe.from, shot.frame);
      const to = await point(step.swipe.to, shot.frame);
      device.swipe(from.x, from.y, to.x, to.y, step.ms ?? 400);
    } else if ('back' in step) {
      device.back();
    } else {
      throw new Error(`unknown step ${JSON.stringify(raw)}`);
    }
    shot = await rest(400);
  }

  // A focused field brings the keyboard's bar up along the bottom edge. Back puts it away and goes nowhere.
  if (device.keyboardShown()) {
    device.back();
    shot = await rest(400);
  }
  if (!shot.settled) warnings.push('the screen was still changing when it was shot');

  const size = device.pngSize(shot.frame);
  if (Boolean(entry.landscape) !== size.width > size.height) {
    warnings.push(`expected ${entry.landscape ? 'landscape' : 'portrait'}, the screen is ${size.width}x${size.height}`);
  }
  const file = join(outDir, entry.area, `${entry.name}.${theme}.png`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, shot.frame);
  rmSync(file.replace(/\.png$/, '.failed.png'), { force: true }); // an earlier run's failure, now out of date

  // "full": the rest of a long page, half a screen at a time, as <name>-2, <name>-3 and so on until it stops moving
  const more = [];
  if (entry.full) {
    let last = shot.frame;
    for (let page = 2; page <= 9; page += 1) {
      device.swipe(size.width / 2, size.height * 0.7, size.width / 2, size.height * 0.2, 900);
      const next = await rest(500);
      if (next.frame.equals(last)) break;
      last = next.frame;
      const pageFile = join(outDir, entry.area, `${entry.name}-${page}.${theme}.png`);
      writeFileSync(pageFile, last);
      more.push({ name: `${entry.name}-${page}`, file: pageFile });
    }
  }
  return { file, path, link: device.link(path), size, density: dp, warnings, more };
}

// --- the run ---

const entries = loadRoutes();
if (!device.booted()) throw new Error(`${device.SERIAL} is not up (tools/v2-check/android/emulator.sh up)`);

const built = existsSync(`${apk}.json`) ? JSON.parse(readFileSync(`${apk}.json`, 'utf8')) : null;
if (!flags['no-install']) {
  console.log(`apk   ${apk}  ${device.install(apk)}${built ? `  (${built.commit}, api ${built.api_url})` : ''}`);
} else if (!device.installed()) {
  throw new Error(`${device.APP_ID} is not installed on ${device.SERIAL}`);
}

const fill = makeResolver(await devLogin());
// An APK built with --mock talks to another port than the backend's: that is where the proxy has to be
if (built && new URL(built.api_url).port !== new URL(api).port && new URL(built.api_url).hostname === '10.0.2.2') {
  await startProxy(Number(new URL(built.api_url).port));
  console.log(`mock  ${proxy.url} -> ${api}`);
}
const nightWas = device.nightMode();
await device.prepare();
// The seed's day, when the stack pinned one, is the device's day too
if (settings.seed_today) device.setClock(settings.seed_today);

const manifest = {
  device: device.SERIAL,
  app: device.APP_ID,
  apk: flags['no-install'] ? null : (built ?? { apk }),
  api,
  slot: String(slot),
  routes: routesDir,
  shots: [],
};
const manifestFile = join(outDir, 'manifest.json');
// A run that is stopped from outside takes its proxy with it
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    proxy?.child.kill();
    process.exit(130);
  });
}
const runStarted = Date.now();
let failed = 0;
let skipped = 0;
let stopped = null;
let restarts = 0;

/** Boots the emulator again after it has gone and puts the device back as the run had it. False if it will not come up. */
async function reboot(theme) {
  const up = spawnSync(join(HERE, 'emulator.sh'), ['up'], { stdio: 'ignore' });
  if (up.status !== 0 || !device.booted()) return false;
  await device.prepare();
  if (settings.seed_today) device.setClock(settings.seed_today);
  device.setTheme(theme);
  session = null;
  return true;
}

try {
  run: for (const theme of themes) {
    device.setTheme(theme);
    session = null; // every theme starts from a fresh install's state
    const queue = [...entries];
    for (let at = 0; at < queue.length; at += 1) {
      const entry = queue[at];
      const entryStarted = Date.now();
      const record = {
        area: entry.area,
        name: entry.name,
        theme,
        landscape: Boolean(entry.landscape),
        ...(entry.mock !== undefined ? { mock: entry.mock } : {}),
      };
      try {
        const shot = await shoot(entry, theme, fill);
        Object.assign(record, {
          file: relative(root, shot.file),
          path: shot.path,
          link: shot.link,
          width: shot.size.width,
          height: shot.size.height,
          density: shot.density,
          warnings: shot.warnings,
        });
        console.log(`ok    ${record.file}  ${shot.link}  ${((Date.now() - entryStarted) / 1000).toFixed(0)}s`);
        for (const warning of shot.warnings) console.log(`      ! ${warning}`);
        for (const page of shot.more) {
          manifest.shots.push({ ...record, name: page.name, mock: null, file: relative(root, page.file), warnings: [] });
        }
      } catch (error) {
        if (error instanceof SignInError && !entry.api) {
          stopped = error.message;
          break run;
        }
        if (error instanceof Skip) {
          skipped += 1;
          console.log(`skip  ${entry.area}/${entry.name}.${theme}  ${error.message}`);
          continue;
        }
        record.error = error.message.split('\n')[0];
        if (!device.booted() && !entry.again && (await reboot(theme))) {
          // The emulator's software renderer dies now and then, whatever is on the screen: once more from a fresh boot
          console.log(`again ${entry.area}/${entry.name}.${theme}  ${device.SERIAL} went away and was booted again`);
          restarts += 1;
          queue.splice(at + 1, 0, { ...entry, again: true });
          continue;
        }
        failed += 1;
        if (!device.booted()) {
          // Nothing more can be shot; say what was open when it went
          console.log(`FAIL  ${entry.area}/${entry.name}.${theme}  ${record.error}`);
          manifest.shots.push(record);
          stopped = `${device.SERIAL} went away during ${entry.area}/${entry.name} (${theme}). Its log: emulator.sh status`;
          break run;
        }
        console.log(`FAIL  ${entry.area}/${entry.name}.${theme}  ${record.error}`);
        // What was on the screen when it went wrong, for whoever reads the run afterwards
        try {
          const seen = join(outDir, entry.area, `${entry.name}.${theme}.failed.png`);
          mkdirSync(dirname(seen), { recursive: true });
          writeFileSync(seen, device.screencap());
          record.failed_file = relative(root, seen);
          console.log(`      the screen at that moment: ${seen}`);
        } catch {
          // the device is not answering; the error above already says what failed
        }
        session = null; // whatever state that left, the next entry starts over
      }
      manifest.shots.push(record);
    }
  }
} finally {
  proxy?.child.kill();
  try {
    device.stopApp();
    if (settings.seed_today) device.setClock(null);
    device.restore(nightWas);
  } catch {
    // the emulator has gone; what was shot is still written below
  }
}

// A run of part of the tables keeps what earlier runs shot of the rest
const earlier = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')).shots : [];
const redone = (old) => manifest.shots.some((now) => now.area === old.area && now.name === old.name && now.theme === old.theme);
manifest.shots.unshift(...earlier.filter((old) => !redone(old)));
mkdirSync(outDir, { recursive: true });
writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 1)}\n`);
const took = Math.round((Date.now() - runStarted) / 1000);
console.log(`${manifest.shots.filter((s) => s.file).length} shots in ${outDir}${failed ? `, ${failed} failed` : ''}${skipped ? `, ${skipped} skipped` : ''}  (${Math.floor(took / 60)}m${String(took % 60).padStart(2, '0')}s)`);
if (restarts) console.log(`the emulator went away and was booted again ${restarts} time${restarts === 1 ? '' : 's'}`);
if (stopped) console.log(`STOPPED  ${stopped}`);
process.exit(failed || stopped ? 1 : 0);
