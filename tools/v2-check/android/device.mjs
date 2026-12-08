// The podpal-v2 emulator as the Android tools see it: adb aimed at one serial, the screen, taps and links.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const SDK = process.env.ANDROID_HOME || '/mnt/hdisk1/toolchains/android-sdk';
export const BUILD_ROOT = process.env.V2_ANDROID_BUILD_ROOT || '/mnt/hdisk1/tmp/podpal-android';
export const SERIAL = `emulator-${process.env.V2_ANDROID_PORT || 5580}`;
export const APP_ID = 'app.podpal';
export const SCHEME = 'podpal';

const ADB = join(SDK, 'platform-tools', 'adb');
// A look at the screen or a tap that hasn't answered by then fails its entry, and the run goes on to the next one
const ADB_CEILING_MS = 120000;
const MARKER = '/data/local/tmp/v2-check-apk.sha256';
const UI_DUMP = '/data/local/tmp/v2-check-ui.xml';

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** Every adb call names the serial, so nothing here can reach another device. `ceiling: 0` waits as long as it takes. */
export function adb(args, { binary = false, ceiling = ADB_CEILING_MS } = {}) {
  return execFileSync(ADB, ['-s', SERIAL, ...args], {
    encoding: binary ? 'buffer' : 'utf8',
    maxBuffer: 512 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
    ...(ceiling ? { timeout: ceiling } : {}),
  });
}

export const sh = (command) => adb(['shell', command]).replace(/\r/g, '');

export function booted() {
  try {
    return sh('getprop sys.boot_completed').trim() === '1';
  } catch {
    return false;
  }
}

// --- the screen ---

/** The display as a PNG, the way round it is being shown. */
export const screencap = () => adb(['exec-out', 'screencap', '-p'], { binary: true });

export const pngSize = (png) => ({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) });

/** Pixels per dp (2.75 on a Pixel 5). */
export const density = () => Number(sh('wm density').match(/(\d+)\s*$/)?.[1] ?? 160) / 160;

/**
 * Waits until the screen has stopped changing: `still` screencaps in a row that are the same picture.
 * Returns the last one, and whether it got there before the ceiling.
 */
export async function settle({ first = 700, still = 4, ceiling = 15000 } = {}) {
  await sleep(first);
  const started = Date.now();
  let last = null;
  let same = 1;
  for (;;) {
    const frame = screencap();
    same = last && frame.equals(last) ? same + 1 : 1;
    last = frame;
    if (same >= still) return { frame, settled: true };
    if (Date.now() - started > ceiling) return { frame, settled: false };
    await sleep(200);
  }
}

// --- what is on it ---

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (text) =>
  text.replace(/&(#x?[0-9a-f]+|\w+);/gi, (whole, code) =>
    code[0] === '#'
      ? String.fromCodePoint(code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1)))
      : (ENTITIES[code] ?? whole),
  );

/** Every node of the accessibility tree that has a size: its text, its label and where it is. */
export function nodes() {
  const xml = sh(`rm -f ${UI_DUMP}; uiautomator dump ${UI_DUMP} > /dev/null 2>&1; cat ${UI_DUMP} 2> /dev/null`);
  if (!xml.includes('<hierarchy')) throw new Error('the screen would not hold still for uiautomator');
  const found = [];
  for (const [, attributes] of xml.matchAll(/<node\b([^>]*)>/g)) {
    const read = (name) => decode(attributes.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? '');
    const box = read('bounds').match(/\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/)?.slice(1).map(Number);
    if (!box || box[2] <= box[0] || box[3] <= box[1]) continue;
    found.push({
      text: read('text'),
      label: read('content-desc'),
      app: read('package') === APP_ID,
      x: (box[0] + box[2]) / 2,
      y: (box[1] + box[3]) / 2,
      box,
    });
  }
  return found;
}

/**
 * Waits for the app to put words on the screen: the launch splash has none. A screen that will not hold
 * still for uiautomator is already past the splash. False if neither has happened by the ceiling.
 */
export async function drawn({ ceiling = 30000 } = {}) {
  const started = Date.now();
  for (;;) {
    // Not while Android's own splash window is still up: the app's loading screen moves behind it, and a
    // link opened as the splash is taken down has killed the emulator (its log ends "Failed to find ColorBuffer")
    const splash = /Splash Screen /.test(sh(`dumpsys window windows | grep -E 'Window #.*Splash Screen ${APP_ID}' || true`));
    try {
      if (!splash && nodes().some((node) => node.app && (node.text || node.label))) return true;
    } catch {
      return true;
    }
    if (Date.now() - started > ceiling) return false;
    await sleep(300);
  }
}

/** Nodes whose text or label is those words (or holds them, with exact: false). */
export function match(all, what) {
  const words = typeof what === 'string' ? what : what.text;
  const exact = typeof what === 'string' ? true : (what.exact ?? true);
  const wanted = words.trim().toLowerCase();
  const is = (value) => (exact ? value.trim() === words.trim() : value.toLowerCase().includes(wanted));
  return all.filter((node) => is(node.text) || is(node.label));
}

/**
 * Polls the tree until the words are on screen; returns the node (the nth match).
 * Given a list, the first of them that is on screen: a control the app may call one thing or another.
 */
export async function appears(what, { ceiling = 20000 } = {}) {
  const started = Date.now();
  let problem = null;
  for (;;) {
    try {
      const all = nodes();
      for (const one of [what].flat()) {
        // nth counts from the last match when it is negative
        const hit = match(all, one).at(typeof one === 'object' ? (one.nth ?? 0) : 0);
        if (hit) return hit;
      }
      problem = null;
    } catch (error) {
      problem = error;
    }
    if (Date.now() - started > ceiling) {
      throw new Error(`never appeared: ${JSON.stringify(what)}${problem ? ` (${problem.message})` : ''}`);
    }
    await sleep(400);
  }
}

/** Polls the tree until every one of the words is on screen at once. */
export async function allAppear(list, { ceiling = 20000 } = {}) {
  const started = Date.now();
  let missing = list;
  let problem = null;
  for (;;) {
    try {
      const all = nodes();
      missing = list.filter((what) => !match(all, what).length);
      if (!missing.length) return;
      problem = null;
    } catch (error) {
      problem = error;
    }
    if (Date.now() - started > ceiling) {
      throw new Error(`never appeared: ${missing.map((what) => JSON.stringify(what)).join(', ')}${problem ? ` (${problem.message})` : ''}`);
    }
    await sleep(400);
  }
}

export async function gone(what, { ceiling = 20000 } = {}) {
  const started = Date.now();
  for (;;) {
    try {
      if (!match(nodes(), what).length) return;
    } catch {
      // a moving screen is not a screen without the words; look again
    }
    if (Date.now() - started > ceiling) throw new Error(`still there: ${JSON.stringify(what)}`);
    await sleep(400);
  }
}

// --- input ---

export const tap = (x, y) => sh(`input tap ${Math.round(x)} ${Math.round(y)}`);
/**
 * The same spot several times, `every` ms apart. The live game's buttons drop a tap that lands while
 * the one before it is still being closed out, which takes this emulator up to about 100 ms.
 */
export async function taps(x, y, times = 1, every = 200) {
  for (let i = 0; i < times; i += 1) {
    if (i) await sleep(every);
    tap(x, y);
  }
}
export const hold = (x, y, ms) => sh(`input swipe ${Math.round(x)} ${Math.round(y)} ${Math.round(x)} ${Math.round(y)} ${Math.round(ms)}`);
export const swipe = (x1, y1, x2, y2, ms = 300) => sh(`input swipe ${[x1, y1, x2, y2, ms].map(Math.round).join(' ')}`);
export const back = () => sh('input keyevent KEYCODE_BACK');
/** Types into whatever has the focus. */
export const type = (text) => sh(`input text '${text.replace(/'/g, "'\\''").replace(/ /g, '%s')}'`);

// --- the app ---

function started(output) {
  const error = output.match(/^Error.*$/m)?.[0];
  if (error) throw new Error(error);
  return output;
}

export const stopApp = () => sh(`am force-stop ${APP_ID}`);
/** Signed out, first-run state. */
export const clearApp = () => sh(`pm clear ${APP_ID}`);
/** As a tap on the icon. */
export const launchApp = () => started(sh(`am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n ${APP_ID}/.MainActivity`));
/** A route as a link through the app's scheme: /players/abc?tab=decks becomes podpal://players/abc?tab=decks. */
export const link = (path) => `${SCHEME}://${String(path).replace(/^\/+/, '')}`;
export const openLink = (path) =>
  started(sh(`am start -W -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d '${link(path).replace(/'/g, '%27')}' ${APP_ID}`));

export const installed = () => {
  try {
    return sh(`pm path ${APP_ID}`).includes('package:');
  } catch {
    return false;
  }
};

/** Installs the APK unless this very file is already on the device. Returns what it did. */
export function install(apk) {
  if (!existsSync(apk)) throw new Error(`no APK at ${apk} (run tools/v2-check/android/build.sh)`);
  const digest = createHash('sha256').update(readFileSync(apk)).digest('hex');
  if (installed() && sh(`cat ${MARKER} 2> /dev/null`).trim() === digest) return 'already installed';
  const output = adb(['install', '-r', '-d', '-g', apk], { ceiling: 0 });
  if (!/Success/.test(output)) throw new Error(`adb install: ${output.trim().split('\n').pop()}`);
  sh(`echo ${digest} > ${MARKER}`);
  return 'installed';
}

// --- the device around the app ---

const DEMO = 'am broadcast -a com.android.systemui.demo';

/** The window that has the focus, as dumpsys names it ('' while there is none, as on the lock screen just after boot). */
export const focus = () => sh('dumpsys window | grep mCurrentFocus').match(/mCurrentFocus=Window\{[^ ]+ [^ ]+ ([^}]+)\}/)?.[1] ?? '';

/**
 * Awake, unlocked, upright, and a status bar that reads the same in every picture (9:41, Wi-Fi, a full battery).
 * Safe to call the moment Android has booted: it waits for the lock screen to go before it touches the status bar.
 */
export async function prepare() {
  sh('input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard; svc power stayon true');
  for (const started = Date.now(); !focus() && Date.now() - started < 30000; ) {
    await sleep(500);
    sh('wm dismiss-keyguard');
  }
  sh('settings put system accelerometer_rotation 0; settings put system user_rotation 0');
  sh('settings put secure immersive_mode_confirmations confirmed');
  // No on-screen keyboard, as in the mocks: a focused field would bring one up over half the picture.
  // The AVD has a hardware keyboard, so Android can be told to leave the soft one down. Set as a change
  // (1, then 0) so the keyboard service hears about it even when 0 was already stored. What is left is
  // a bar along the bottom edge while a field has the focus; shots.mjs puts that away before it shoots.
  sh('settings put secure show_ime_with_hard_keyboard 1; settings put secure show_ime_with_hard_keyboard 0');
  // The emulator's battery is always charging, and Android announces that with a chip that slides the
  // status bar's contents away for a few seconds. Unplugged and full, there is nothing to announce.
  sh('dumpsys battery unplug; dumpsys battery set level 100');
  sh('settings put global sysui_demo_allowed 1');
  const clock = `${DEMO} -e command clock -e hhmm 0941 > /dev/null`;
  sh(`${DEMO} -e command exit > /dev/null`);
  sh(
    [
      `${DEMO} -e command enter`,
      `${DEMO} -e command battery -e level 100 -e plugged false`,
      `${DEMO} -e command network -e wifi show -e level 4 -e fully true`,
      `${DEMO} -e command network -e mobile hide`, // shown, it reads "3G" whatever data type it is given
      `${DEMO} -e command notifications -e visible false`,
    ].join(' > /dev/null; ') + ` > /dev/null; ${clock}`,
  );
  // The clock is told twice: just after boot the status bar can miss the first telling and keep the real time.
  // (Not the rest: a second "wifi show" draws a second Wi-Fi icon.)
  await sleep(1500);
  sh(clock);
  await settle({ first: 500 });
}

/**
 * The device's own clock moved to noon of the seed's day (YYYY-MM-DD), so "This week", "3d ago" and the
 * season's days left read as they do in the mocks. The emulator image allows root; network time is switched
 * off first so the clock stays put. `null` gives the real time back.
 */
export function setClock(day) {
  const stamp = (date) =>
    [date.getUTCMonth() + 1, date.getUTCDate(), date.getUTCHours(), date.getUTCMinutes()].map((n) => String(n).padStart(2, '0')).join('') +
    date.getUTCFullYear();
  if (day) {
    sh(`su 0 settings put global auto_time 0; su 0 date -u ${stamp(new Date(`${day}T12:00:00Z`))}`);
  } else {
    sh(`su 0 date -u ${stamp(new Date())}; su 0 settings put global auto_time 1`);
  }
}

/**
 * Android's "Remove animations" on or off. The app reads it when it starts, so set it before the app is opened.
 * On, the home strip stands on its first card with its numbers already counted.
 */
export const setStill = (on) => sh(`settings put global transition_animation_scale ${on ? 0 : 1}; settings put global animator_duration_scale ${on ? 0 : 1}`);

export function restore(nightWas) {
  setStill(false);
  sh(`${DEMO} -e command exit > /dev/null`);
  sh('dumpsys battery reset');
  sh(`cmd uimode night ${nightWas}`);
}

/** Whether the on-screen keyboard is up. */
export const keyboardShown = () => /mInputShown=true/.test(sh('dumpsys input_method | grep mInputShown'));

/** 'yes', 'no' or 'auto'. */
export const nightMode = () => sh('cmd uimode night').match(/Night mode: (\w+)/)?.[1] ?? 'no';
export const setTheme = (theme) => sh(`cmd uimode night ${theme === 'day' ? 'no' : 'yes'}`);
