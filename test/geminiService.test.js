const { test, beforeEach, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const { getWords, getModels, isRetryable } = require('../src/services/geminiService');

const originalPost = axios.post;
const ENV_KEYS = ['GEMINI_API_KEY', 'GEMINI_MODEL', 'GEMINI_FALLBACK_MODELS', 'GEMINI_TIMEOUT_MS'];
let savedEnv;
let calls;

const WORDS = Array.from({ length: 5 }, (_, i) => ({
  word: `word${i}`,
  description: 'descrição',
  useCase: 'example',
}));

const okResponse = () => ({
  data: { candidates: [{ content: { parts: [{ text: JSON.stringify(WORDS) }] } }] },
});

const httpError = (status, message = 'erro') =>
  Object.assign(new Error(message), { response: { status, data: { error: { message } } } });

// Substitui a chamada HTTP: cada modelo responde conforme o mapa recebido
function stubModels(behaviour) {
  axios.post = async (url) => {
    const model = url.match(/models\/(.+):generateContent/)[1];
    calls.push(model);
    const result = behaviour[model];
    if (result instanceof Error) throw result;
    return result();
  };
}

beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  process.env.GEMINI_API_KEY = 'chave-de-teste';
  process.env.GEMINI_MODEL = 'principal';
  process.env.GEMINI_FALLBACK_MODELS = 'reserva-1,reserva-2';
  delete process.env.GEMINI_TIMEOUT_MS;
  calls = [];
  // Silencia os avisos de troca de modelo durante os testes
  mock.method(console, 'warn', () => {});
});

afterEach(() => {
  axios.post = originalPost;
  mock.restoreAll();
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

test('usa o modelo principal quando ele responde', async () => {
  stubModels({ principal: okResponse });
  assert.equal((await getWords()).length, 5);
  assert.deepEqual(calls, ['principal']);
});

test('principal com 503: responde pelo primeiro modelo de reserva', async () => {
  stubModels({ principal: httpError(503, 'high demand'), 'reserva-1': okResponse });
  assert.equal((await getWords()).length, 5);
  assert.deepEqual(calls, ['principal', 'reserva-1']);
});

test('timeout e 429 também passam para o próximo modelo', async () => {
  stubModels({
    principal: Object.assign(new Error('timeout of 8000ms exceeded'), { code: 'ECONNABORTED' }),
    'reserva-1': httpError(429, 'quota'),
    'reserva-2': okResponse,
  });
  assert.equal((await getWords()).length, 5);
  assert.deepEqual(calls, ['principal', 'reserva-1', 'reserva-2']);
});

test('resposta fora do formato passa para o próximo modelo', async () => {
  stubModels({
    principal: () => ({ data: { candidates: [{ content: { parts: [{ text: 'não é json' }] } }] } }),
    'reserva-1': okResponse,
  });
  assert.equal((await getWords()).length, 5);
  assert.deepEqual(calls, ['principal', 'reserva-1']);
});

test('chave inválida (400) não tenta outros modelos', async () => {
  stubModels({ principal: httpError(400, 'API key not valid') });
  await assert.rejects(getWords(), /API key not valid/);
  assert.deepEqual(calls, ['principal']);
});

test('todos falhando: lança o último erro (a rota usa a lista fixa)', async () => {
  stubModels({
    principal: httpError(503),
    'reserva-1': httpError(503),
    'reserva-2': httpError(500, 'último'),
  });
  await assert.rejects(getWords(), /último/);
  assert.deepEqual(calls, ['principal', 'reserva-1', 'reserva-2']);
});

test('sem chave: falha sem chamar o Gemini', async () => {
  process.env.GEMINI_API_KEY = '';
  stubModels({});
  await assert.rejects(getWords(), /GEMINI_API_KEY/);
  assert.deepEqual(calls, []);
});

test('getModels remove repetidos', () => {
  process.env.GEMINI_FALLBACK_MODELS = 'reserva-1, principal ,reserva-1';
  assert.deepEqual(getModels(), ['principal', 'reserva-1']);
});

test('getModels: variável vazia usa o padrão e "none" desliga a reserva', () => {
  process.env.GEMINI_FALLBACK_MODELS = '';
  assert.deepEqual(getModels(), ['principal', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest']);
  process.env.GEMINI_FALLBACK_MODELS = 'none';
  assert.deepEqual(getModels(), ['principal']);
});

test('isRetryable: tenta de novo em sobrecarga, não em erro de chave', () => {
  for (const status of [404, 429, 500, 503, 504]) assert.ok(isRetryable(httpError(status)), String(status));
  for (const status of [400, 401, 403]) assert.equal(isRetryable(httpError(status)), false, String(status));
  assert.ok(isRetryable(new Error('timeout')));
});
