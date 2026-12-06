import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
import { createApp } from '../../Backend/dist/src/app.js';
import { openDb } from '../../Backend/dist/src/db.js';
import { loadConfig } from '../../Backend/dist/src/config.js';
import { WorkerStore } from '../../Backend/dist/src/workers/store.js';
import { createContext } from '../../Backend/dist/src/context.js';
import { hashPassword } from '../../Backend/dist/src/auth.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abdendance-browser-'));
const webDir = path.join(dir, 'dist');
fs.cpSync(new URL('../dist/', import.meta.url), webDir, { recursive: true });
const cfg = loadConfig({ dataDir: path.join(dir, 'data'), webDir, offlineUsers: ['gate1','gate2'] });
const db = openDb(cfg.dataDir), store = new WorkerStore(cfg);
const ctx = createContext(cfg, db, store);
const workers = [
  { id: '30207060200295', name: 'Nadia Fixture', idCard: { irCode: 'GT1001' }, position: 'Engineer', company: 'Fixtures' },
  { id: '30501011229712', name: 'Terminated Fixture', idCard: { irCode: 'GT1002' }, isTerminated: true, terminationDetails: { reason: 'Fixture' } },
  ...Array.from({ length:8998 }, (_, index) => ({
    id: '295010101' + String(index + 1).padStart(5, '0'),
    name: 'Synthetic Worker ' + (index + 1), company: 'Fixtures',
  })),
];
await store.replaceFromBuffer(Buffer.from(JSON.stringify(workers)));
const password = 'fixture-password-12', hash = await hashPassword(password);
db.prepare("INSERT INTO users(username,password_hash,role) VALUES ('boss',?,'ADMIN'),('gate1',?,'USER'),('gate2',?,'USER')").run(hash,hash,hash);
ctx.processor.start();
const server = createApp(cfg, db, store, ctx).listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const launch = { executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox', '--disable-dev-shm-usage'] };
let browser;
const passed = name => console.log('PASS  ' + name);
async function ready(page) {
  await page.getByText('Offline ready', { exact:true }).waitFor();
  assert.equal(await page.locator('progress').getAttribute('value'), '100');
}
async function setup(page, username) {
  await page.goto(origin + '/offline');
  await page.locator('#u').fill(username);
  await page.locator('#p').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('link', { name: 'Offline setup', exact:true }).click();
  await ready(page);
}
async function scan(page, id, direction, status, card = 'national', verification) {
  await page.getByRole('radio', { name: direction }).click();
  await page.locator('#card-type').selectOption(card);
  await page.getByRole('button', { name: 'Type ID' }).click();
  await page.getByLabel('ID number').fill(id);
  await page.getByRole('button', { name: 'Check and record' }).click();
  await page.getByText(status, { exact:true }).waitFor();
  await page.getByText(/Saved on this device/).waitFor();
  if (verification) await page.getByText(verification, {exact:true}).waitFor();
  await page.getByRole('button', { name: /next scan|scan next|next/i }).click();
}
async function until(fn, timeout = 18000) {
  const start = Date.now();
  while (!(await fn())) {
    if (Date.now() - start > timeout) throw Error('Condition did not become true');
    await new Promise(resolve => setTimeout(resolve, 100));
  }
}
try {
  browser = await chromium.launch(launch);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  page.on('pageerror', error => console.error('Browser error:', error.message));
  await setup(page, 'gate1');
  assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).active.state), 'activated');
  const manifest = await (await context.request.get(origin + '/manifest.webmanifest')).json();
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.icons.length, 2);
  assert.equal(await page.locator('dt').filter({ hasText:'Workers' }).locator('xpath=following-sibling::dd[1]').innerText(), '9000');
  const originalVersion = await page.locator('dt').filter({ hasText:'Worker version' }).locator('xpath=following-sibling::dd[1]').innerText();
  passed('authorized login, service worker, manifest, SHA-256 worker verification and readiness');

  await store.replaceFromBuffer(Buffer.from(JSON.stringify([...workers, { id:'29501010109001', name:'New Fixture' }])));
  await page.route('**/api/workers/offline-snapshot?*', async route => {
    const actual = await route.fetch();
    await route.fulfill({ response: actual, body: '{"incomplete":true}' });
  });
  await page.getByRole('button', { name:'Verify and refresh workers' }).click();
  await page.getByText(/last verified worker list/).waitFor();
  assert.equal(await page.locator('dt').filter({ hasText:'Worker version' }).locator('xpath=following-sibling::dd[1]').innerText(), originalVersion);
  await page.unroute('**/api/workers/offline-snapshot?*');
  passed('incomplete update preserves the previous worker list');

  await page.locator("header").getByText("Online mode", { exact:true }).waitFor();
  await context.setOffline(true);

// import assert from 'node:assert/strict';
// import fs from 'node:fs';
// import os from 'node:os';
// import path from 'node:path';
// import { fileURLToPath } from 'node:url';
// import { once } from 'node:events';
// import { execFileSync } from 'node:child_process';
// import { chromium } from 'playwright-core';
// import { createApp } from '../../Backend/dist/src/app.js';
// import { openDb } from '../../Backend/dist/src/db.js';
// import { loadConfig } from '../../Backend/dist/src/config.js';
// import { WorkerStore } from '../../Backend/dist/src/workers/store.js';
// import { createContext } from '../../Backend/dist/src/context.js';
// import { hashPassword } from '../../Backend/dist/src/auth.js';

// const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abdendance-browser-'));
// const webDir = path.join(dir, 'dist');
// fs.cpSync(new URL('../dist/', import.meta.url), webDir, { recursive: true });
// const cfg = loadConfig({ dataDir: path.join(dir, 'data'), webDir, offlineUsers: ['gate1','gate2'] });
// const db = openDb(cfg.dataDir), store = new WorkerStore(cfg);
// const ctx = createContext(cfg, db, store);
// const workers = [
//   { id: '30207060200295', name: 'Nadia Fixture', idCard: { irCode: 'GT1001' }, position: 'Engineer', company: 'Fixtures' },
//   { id: '30501011229712', name: 'Terminated Fixture', idCard: { irCode: 'GT1002' }, isTerminated: true, terminationDetails: { reason: 'Fixture' } },
//   ...Array.from({ length:8998 }, (_, index) => ({
//     id: '295010101' + String(index + 1).padStart(5, '0'),
//     name: 'Synthetic Worker ' + (index + 1), company: 'Fixtures',
//   })),
// ];
// await store.replaceFromBuffer(Buffer.from(JSON.stringify(workers)));
// const password = 'fixture-password-12', hash = await hashPassword(password);
// db.prepare("INSERT INTO users(username,password_hash,role) VALUES ('boss',?,'ADMIN'),('gate1',?,'USER'),('gate2',?,'USER')").run(hash,hash,hash);
// ctx.processor.start();
// const server = createApp(cfg, db, store, ctx).listen(0, '127.0.0.1');
// await once(server, 'listening');
// const origin = 'http://127.0.0.1:' + server.address().port;
// const launch = { executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox', '--disable-dev-shm-usage'] };
// let browser;
// const passed = name => console.log('PASS  ' + name);
// async function ready(page) {
//   await page.getByText('Offline ready', { exact:true }).waitFor();
//   assert.equal(await page.locator('progress').getAttribute('value'), '100');
// }
// async function setup(page, username) {
//   await page.goto(origin + '/offline');
//   await page.locator('#u').fill(username);
//   await page.locator('#p').fill(password);
//   await page.getByRole('button', { name: 'Sign in' }).click();
//   await page.getByRole('link', { name: 'Offline setup', exact:true }).click();
//   await ready(page);
// }
// async function scan(page, id, direction, status, card = 'national', verification) {
//   await page.getByRole('radio', { name: direction }).click();
//   await page.locator('#card-type').selectOption(card);
//   await page.getByRole('button', { name: 'Type ID' }).click();
//   await page.getByLabel('ID number').fill(id);
//   await page.getByRole('button', { name: 'Check and record' }).click();
//   await page.getByText(status, { exact:true }).waitFor();
//   await page.getByText(/Saved on this device/).waitFor();
//   if (verification) await page.getByText(verification, {exact:true}).waitFor();
//   await page.getByRole('button', { name: /next scan|scan next|next/i }).click();
// }
// async function until(fn, timeout = 18000) {
//   const start = Date.now();
//   while (!(await fn())) {
//     if (Date.now() - start > timeout) throw Error('Condition did not become true');
//     await new Promise(resolve => setTimeout(resolve, 100));
//   }
// }
// try {
//   browser = await chromium.launch(launch);
//   const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
//   const page = await context.newPage();
//   page.on('pageerror', error => console.error('Browser error:', error.message));
//   await setup(page, 'gate1');
//   assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).active.state), 'activated');
//   const manifest = await (await context.request.get(origin + '/manifest.webmanifest')).json();
//   assert.equal(manifest.display, 'standalone');
//   assert.equal(manifest.icons.length, 2);
//   assert.equal(await page.locator('dt').filter({ hasText:'Workers' }).locator('xpath=following-sibling::dd[1]').innerText(), '9000');
//   const originalVersion = await page.locator('dt').filter({ hasText:'Worker version' }).locator('xpath=following-sibling::dd[1]').innerText();
//   passed('authorized login, service worker, manifest, SHA-256 worker verification and readiness');

//   await store.replaceFromBuffer(Buffer.from(JSON.stringify([...workers, { id:'29501010109001', name:'New Fixture' }])));
//   await page.route('**/api/workers/offline-snapshot?*', async route => {
//     const actual = await route.fetch();
//     await route.fulfill({ response: actual, body: '{"incomplete":true}' });
//   });
//   await page.getByRole('button', { name:'Verify and refresh workers' }).click();
//   await page.getByText(/last verified worker list/).waitFor();
//   assert.equal(await page.locator('dt').filter({ hasText:'Worker version' }).locator('xpath=following-sibling::dd[1]').innerText(), originalVersion);
//   await page.unroute('**/api/workers/offline-snapshot?*');
//   passed('incomplete update preserves the previous worker list');

//   await context.setOffline(true);
//   await page.reload();
//   await ready(page);
//   await page.getByRole('link', { name:'Back to scanner' }).click();
//   await scan(page, '٣٠٢٠٧٠٦٠٢٠٠٢٩٥', 'Entry', 'APPROVED');
//   await scan(page, 'GT1001', 'Entry', 'ALREADY REGISTERED', 'employee');
//   await scan(page, 'GT1001', 'Exit', 'APPROVED', 'employee');
//   await scan(page, 'GT1002', 'Entry', 'BLOCKED', 'employee');
//   await scan(page, '29501010100021', 'Exit', 'APPROVED', 'national', 'Check-in Not Verified');
//   const secondTab = await context.newPage();
//   await secondTab.goto(origin + '/offline');
//   await ready(secondTab);
//   assert.equal(await secondTab.locator('dt').filter({ hasText:'Pending operations' }).locator('xpath=following-sibling::dd[1]').innerText(), '5');
//   await page.close();
//   passed('offline restart, session restoration, both ID lookup types, IN/OUT, duplicates, termination and persistent queue');

//   let requests = 0;
//   await secondTab.route('**/api/scans/offline-sync', async route => {
//     requests++;
//     if (requests === 1) await route.abort();
//     else await route.continue();
//   });
//   await context.setOffline(false);
//   await until(() => requests > 0);
//   assert.equal(db.prepare('SELECT COUNT(*) AS n FROM operations').get().n, 0);
//   await until(() => db.prepare("SELECT COUNT(*) AS n FROM operations WHERE state='COMPLETED'").get().n === 5, 45000);
//   const rows = db.prepare('SELECT ts_iso,offline_received_at,scanned_username,outcome FROM operations ORDER BY id').all();
//   assert.deepEqual(rows.map(row => row.outcome), ['APPROVED','ALREADY_REGISTERED','APPROVED','NOT_APPROVED','APPROVED']);
//   assert.ok(rows.every(row => row.scanned_username === 'gate1' && row.ts_iso < row.offline_received_at));
//   assert.deepEqual(db.prepare("SELECT check_in_verification AS status FROM operations WHERE direction='OUT' ORDER BY id").all(),
//     [{ status:'VERIFIED' }, { status:'UNVERIFIED_CHECK_IN' }]);
//   passed('automatic reconnect, aborted request retry, ordered SQLite/Excel writes and original timestamps');

//   const other = await browser.newContext({ viewport: { width:390, height:844 }, isMobile:true, hasTouch:true });
//   const otherPage = await other.newPage();
//   await setup(otherPage, 'gate2');
//   assert.equal(await otherPage.locator('dt').filter({ hasText:'Pending operations' }).locator('xpath=following-sibling::dd[1]').innerText(), '0');
//   passed('separate device context and account data');
//   await other.close();

//   await secondTab.evaluate(async () => {
//     const name = (await caches.keys()).find(key => key.startsWith('abdendance-static-'));
//     await (await caches.open(name)).put('/favicon.svg', new Response('bad'));
//   });
//   await context.setOffline(true);
//   await secondTab.getByRole('button', { name:'Verify and refresh workers' }).click();
//   await secondTab.getByText('/favicon.svg', { exact:true }).waitFor();
//   assert.notEqual(await secondTab.locator('progress').getAttribute('value'), '100');
//   await context.setOffline(false);
//   await until(async () => (await secondTab.locator('progress').getAttribute('value')) === '100');
//   passed('corrupted asset blocks 100% readiness and is repaired online');

//   fs.appendFileSync(path.join(webDir, 'manifest.webmanifest'), '\n');
//   execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/generate-sw.mjs', import.meta.url))], { cwd: dir });
//   await secondTab.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
//   await secondTab.getByRole('button', { name:'Apply update' }).click();
//   await ready(secondTab);
//   const names = await secondTab.evaluate(async () => (await caches.keys()).filter(key => key.startsWith('abdendance-static-')));
//   assert.equal(names.length, 1);
//   passed('application update activation and old cache cleanup');
//   await secondTab.getByRole('button', { name:'العربية' }).click();
//   await secondTab.getByRole('heading', { name:'إعداد واستعادة العمل دون اتصال' }).waitFor();
//   assert.equal(await secondTab.locator('html').getAttribute('dir'), 'rtl');
//   passed('Arabic offline setup and RTL');
// } finally {
//   await browser?.close();
//   await new Promise(resolve => server.close(resolve));
//   await ctx.processor.stop();
//   db.close();
//   fs.rmSync(dir, { recursive:true, force:true });
// }
