import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearManejadorWeb } from '../src/servidorWeb.ts';

test('sirve la SPA, assets, fallback y healthcheck', async (t) => {
  const directorio = await mkdtemp(join(tmpdir(), 'truco-web-'));
  await mkdir(join(directorio, 'assets'));
  await writeFile(join(directorio, 'index.html'), '<main>Truco</main>');
  await writeFile(join(directorio, 'assets', 'app.js'), 'console.log("ok");');
  const servidor = createServer(crearManejadorWeb(directorio));
  await new Promise<void>((resolve, reject) => {
    servidor.once('error', reject);
    servidor.listen(0, '127.0.0.1', resolve);
  });
  t.after(async () => {
    await new Promise<void>((resolve) => servidor.close(() => resolve()));
    await rm(directorio, { recursive: true, force: true });
  });

  const direccion = servidor.address();
  if (direccion === null || typeof direccion === 'string') {
    throw new Error('El servidor HTTP no tiene un puerto TCP.');
  }
  const base = `http://127.0.0.1:${direccion.port}`;
  const inicio = await fetch(`${base}/`);
  assert.equal(inicio.status, 200);
  assert.match(await inicio.text(), /<main>Truco<\/main>/);
  assert.equal(inicio.headers.get('content-type'), 'text/html; charset=utf-8');

  const asset = await fetch(`${base}/assets/app.js`);
  assert.equal(asset.status, 200);
  assert.equal(asset.headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.equal(asset.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.equal(await asset.text(), 'console.log("ok");');

  const rutaSpa = await fetch(`${base}/sala/ABC123`);
  assert.equal(rutaSpa.status, 200);
  assert.equal(await rutaSpa.text(), await readFile(join(directorio, 'index.html'), 'utf8'));

  const assetInexistente = await fetch(`${base}/assets/no-existe.js`);
  assert.equal(assetInexistente.status, 404);

  const health = await fetch(`${base}/healthz`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { ok: true });
});

test('informa cuando todavía no existe la compilación web', async (t) => {
  const directorio = await mkdtemp(join(tmpdir(), 'truco-web-vacia-'));
  const servidor = createServer(crearManejadorWeb(directorio));
  await new Promise<void>((resolve, reject) => {
    servidor.once('error', reject);
    servidor.listen(0, '127.0.0.1', resolve);
  });
  t.after(async () => {
    await new Promise<void>((resolve) => servidor.close(() => resolve()));
    await rm(directorio, { recursive: true, force: true });
  });

  const direccion = servidor.address();
  if (direccion === null || typeof direccion === 'string') {
    throw new Error('El servidor HTTP no tiene un puerto TCP.');
  }
  const respuesta = await fetch(`http://127.0.0.1:${direccion.port}/`);
  assert.equal(respuesta.status, 503);
  assert.match(await respuesta.text(), /npm run web:build/);
});
