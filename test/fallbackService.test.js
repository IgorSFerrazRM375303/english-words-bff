const { test } = require('node:test');
const assert = require('node:assert/strict');
const fallbackWords = require('../src/data/fallbackWords.json');
const { getFallbackWords } = require('../src/services/fallbackService');
const { validateWords } = require('../src/utils/validateWords');

test('a lista fixa é toda válida e sem repetições', () => {
  assert.equal(validateWords(fallbackWords).length, fallbackWords.length);
});

test('sorteia 5 palavras distintas por padrão', () => {
  const words = getFallbackWords();
  assert.equal(words.length, 5);
  assert.equal(new Set(words.map((w) => w.word)).size, 5);
});

test('não altera a lista original ao sortear', () => {
  const before = JSON.stringify(fallbackWords);
  getFallbackWords(10);
  assert.equal(JSON.stringify(fallbackWords), before);
});
