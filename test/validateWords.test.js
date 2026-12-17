const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateWords } = require('../src/utils/validateWords');

const word = (w) => ({ word: w, description: 'descrição', useCase: 'example' });

test('aceita uma lista válida', () => {
  assert.equal(validateWords([word('a'), word('b')]).length, 2);
});

test('rejeita entrada que não é array', () => {
  assert.throws(() => validateWords({ word: 'x' }), /não é um array/);
});

test('rejeita array vazio ou sem itens válidos', () => {
  assert.throws(() => validateWords([]), /Nenhuma palavra válida/);
  assert.throws(() => validateWords([null, 1, 'x']), /Nenhuma palavra válida/);
});

test('descarta itens com campo ausente, vazio ou que não é texto', () => {
  const result = validateWords([
    word('ok'),
    { word: 'sem-uso', description: 'd' },
    { word: '   ', description: 'd', useCase: 'u' },
    { word: 1, description: 'd', useCase: 'u' },
  ]);
  assert.deepEqual(result.map((w) => w.word), ['ok']);
});

test('descarta palavras repetidas, ignorando maiúsculas e espaços', () => {
  const result = validateWords([word('Bias'), word(' bias ')]);
  assert.deepEqual(result.map((w) => w.word), ['Bias']);
});

test('remove campos extras e espaços nas pontas', () => {
  const [result] = validateWords([{ word: ' a ', description: ' d ', useCase: ' u ', extra: 1 }]);
  assert.deepEqual(result, { word: 'a', description: 'd', useCase: 'u' });
});
