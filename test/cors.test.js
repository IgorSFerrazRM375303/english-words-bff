const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseOrigins, isAllowed, buildCorsOptions } = require('../src/config/cors');

const rules = parseOrigins(
  'https://english-words-web-jet.vercel.app/, https://english-words-web-*-fiap-ead8.vercel.app'
);

test('libera o site e as prévias da Vercel', () => {
  assert.ok(isAllowed('https://english-words-web-jet.vercel.app', rules));
  assert.ok(isAllowed('https://english-words-web-git-feat-x-fiap-ead8.vercel.app', rules));
  assert.ok(isAllowed('https://english-words-web-abc123-fiap-ead8.vercel.app', rules));
});

test('bloqueia origens parecidas que não são nossas', () => {
  for (const origin of [
    'https://english-words-web.vercel.app',
    'https://english-words-web-evil.vercel.app',
    'https://english-words-web-jet.vercel.app.evil.com',
    'http://english-words-web-jet.vercel.app',
    'https://english-words-web-a.b-fiap-ead8.vercel.app',
  ]) {
    assert.equal(isAllowed(origin, rules), false, origin);
  }
});

test('sem ALLOWED_ORIGINS, libera só o localhost', () => {
  assert.deepEqual(parseOrigins(''), ['http://localhost:3000', 'http://127.0.0.1:3000']);
});

test('chamadas sem Origin (servidor, curl) são liberadas', async () => {
  const { origin } = buildCorsOptions('https://english-words-web-jet.vercel.app');
  const allowed = await new Promise((resolve) => origin(undefined, (_, ok) => resolve(ok)));
  assert.equal(allowed, true);
});
