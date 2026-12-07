// Serve a folder of exported files, falling back to index.html for app routes.
// Usage: node serve-static.mjs <dir> <port> [api origin]
// With an API origin (http://127.0.0.1:7901), /api is passed on to it, the way apps/web/nginx.conf
// passes it to the backend: that makes a built web app (apps/web/dist) a whole site on one origin.
import { createServer, request as httpRequest } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';

const [dir, port] = [resolve(process.argv[2] ?? '.'), Number(process.argv[3] ?? 8080)];
const api = process.argv[4] ? new URL(process.argv[4]) : null;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.map': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
  '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json',
};

function passOn(request, response) {
  const upstream = httpRequest(
    { host: api.hostname, port: api.port, path: request.url, method: request.method, headers: { ...request.headers, host: api.host } },
    (answer) => {
      response.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(response);
    },
  );
  upstream.on('error', () => response.writeHead(502).end('Bad gateway'));
  request.pipe(upstream);
}

async function fileFor(urlPath) {
  const wanted = join(dir, normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, ''));
  for (const candidate of [wanted, join(wanted, 'index.html'), `${wanted}.html`]) {
    if ((await stat(candidate).catch(() => null))?.isFile()) return candidate;
  }
  return extname(urlPath) ? null : join(dir, 'index.html');
}

createServer(async (request, response) => {
  if (api && /^\/api(\/|$|\?)/.test(request.url)) return passOn(request, response);
  const file = await fileFor(new URL(request.url, 'http://localhost').pathname);
  const body = file && (await readFile(file).catch(() => null));
  if (!body) {
    response.writeHead(404).end('Not found');
    return;
  }
  response.writeHead(200, {
    'Content-Type': file.endsWith('/manifest.json') ? 'application/manifest+json' : (TYPES[extname(file)] ?? 'application/octet-stream'),
    'Cache-Control': 'no-store',
    // expo-sqlite on the web needs SharedArrayBuffer, which browsers only give to isolated pages.
    // The web app does not, and nginx sends it no such headers.
    ...(api ? null : { 'Cross-Origin-Embedder-Policy': 'credentialless', 'Cross-Origin-Opener-Policy': 'same-origin' }),
  });
  response.end(body);
}).listen(port, '127.0.0.1', () => console.log(`serving ${dir} on http://127.0.0.1:${port}`));
