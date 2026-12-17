const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

// Sem chave do Gemini: /ask deve responder com a lista fixa, sem acessar a rede.
// As variáveis são definidas antes de carregar o app (o dotenv não sobrescreve as existentes).
process.env.GEMINI_API_KEY = '';
process.env.ALLOWED_ORIGINS = 'https://site-de-teste.example';

const app = require('../src/app');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

test('GET / descreve a API', async () => {
  const res = await fetch(`${baseUrl}/`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.name, 'english-words-bff');
  assert.ok(body.endpoints['GET /ask']);
});

test('GET /health responde ok', async () => {
  const res = await fetch(`${baseUrl}/health`);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).status, 'ok');
});

test('GET /ask sem chave usa a lista fixa e mantém o contrato', async () => {
  const res = await fetch(`${baseUrl}/ask`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-words-source'), 'fallback');

  const words = await res.json();
  assert.equal(words.length, 5);
  for (const w of words) {
    assert.deepEqual(Object.keys(w), ['word', 'description', 'useCase']);
  }
});

test('CORS: libera a origem configurada e expõe X-Words-Source', async () => {
  const res = await fetch(`${baseUrl}/health`, { headers: { Origin: 'https://site-de-teste.example' } });
  assert.equal(res.headers.get('access-control-allow-origin'), 'https://site-de-teste.example');
  assert.match(res.headers.get('access-control-expose-headers'), /X-Words-Source/);
});

test('CORS: não libera origem desconhecida', async () => {
  const res = await fetch(`${baseUrl}/health`, { headers: { Origin: 'https://evil.example' } });
  assert.equal(res.headers.get('access-control-allow-origin'), null);
});
