#!/usr/bin/env node
// A stand-in for the slot's backend that the emulator's app talks to, so one entry of a route table can
// be given faked API answers (its "api" field) the way the web tables' "mock" does. Everything else
// is passed straight on to the real backend.
//
//   node tools/v2-check/android/mock-proxy.mjs --slot 31 [--port 6931] [--backend http://127.0.0.1:7931]
//
// shots.mjs starts and stops it by itself when the APK was built with build.sh --mock; run it by hand
// only to poke at the app. It listens on 127.0.0.1:<6900 + slot> (the slot's native preview port, so
// not while `stack.sh native` is up for the same slot), which the emulator reaches as 10.0.2.2.
//
// Rules are set by the tool that drives the app:
//   PUT    /__mock   { "**/api/v1/pods/": { "json": [] }, "**/api/v1/auth/me": "hold", ... }
//   DELETE /__mock   no rules; requests that were being held are dropped
//   GET    /__mock   the rules and how often each was used
// A pattern is matched against the whole URL: ** is anything, * is anything but a slash. An answer is
// { "json": ..., "status": 200 } or "hold" (never answered).
import http from 'node:http';
import { parseArgs, slotSettings, usage } from '../lib.mjs';

const { flags } = parseArgs();
if (flags.help) {
  console.log(usage(import.meta.url));
  process.exit(0);
}
const slot = flags.slot ?? 0;
const settings = slotSettings(slot);
const backend = new URL(String(flags.backend || settings.backend_url || `http://127.0.0.1:${7900 + Number(slot)}`));
const port = Number(flags.port || 6900 + Number(slot));

let rules = [];
const held = new Set();

const toRegExp = (pattern) =>
  new RegExp(
    `^${pattern
      .split('**')
      .map((part) => part.split('*').map((piece) => piece.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*'))
      .join('.*')}$`,
  );

function body(request) {
  return new Promise((done, fail) => {
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', () => done(Buffer.concat(chunks)));
    request.on('error', fail);
  });
}

function drop() {
  for (const socket of held) socket.destroy();
  held.clear();
}

async function control(request, response) {
  if (request.method === 'PUT') {
    const given = JSON.parse((await body(request)).toString('utf8') || '{}');
    drop();
    rules = Object.entries(given).map(([pattern, answer]) => ({ pattern, test: toRegExp(pattern), answer, used: 0 }));
  } else if (request.method === 'DELETE') {
    drop();
    rules = [];
  }
  response.writeHead(200, { 'content-type': 'application/json' });
  response.end(JSON.stringify(rules.map(({ pattern, used }) => ({ pattern, used }))));
}

const server = http.createServer(async (request, response) => {
  try {
    if (request.url === '/__mock') return await control(request, response);
    const url = `http://${request.headers.host ?? 'app'}${request.url}`;
    const rule = request.method === 'OPTIONS' ? null : rules.find((candidate) => candidate.test.test(url));
    if (rule) {
      rule.used += 1;
      if (rule.answer === 'hold') {
        held.add(request.socket);
        request.socket.on('close', () => held.delete(request.socket));
        return undefined;
      }
      response.writeHead(rule.answer.status ?? 200, { 'content-type': 'application/json' });
      return response.end(JSON.stringify(rule.answer.json ?? null));
    }
    const onward = http.request(
      { host: backend.hostname, port: backend.port, method: request.method, path: request.url, headers: { ...request.headers, host: backend.host } },
      (answer) => {
        response.writeHead(answer.statusCode ?? 502, answer.headers);
        answer.pipe(response);
      },
    );
    onward.on('error', (error) => {
      if (!response.headersSent) response.writeHead(502, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ detail: `mock-proxy: ${error.message}` }));
    });
    request.pipe(onward);
  } catch (error) {
    if (!response.headersSent) response.writeHead(500, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ detail: `mock-proxy: ${error.message}` }));
  }
  return undefined;
});

server.on('error', (error) => {
  console.error(`mock-proxy: ${error.code === 'EADDRINUSE' ? `port ${port} is in use (is the slot's native preview up?)` : error.message}`);
  process.exit(1);
});
server.listen(port, '127.0.0.1', () => console.log(`mock-proxy  http://127.0.0.1:${port} -> ${backend.origin}`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(0));
