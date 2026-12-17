const fallbackWords = require('../data/fallbackWords.json');

/**
 * Sorteia palavras da lista fixa, usada quando o Gemini falha.
 * Embaralha uma cópia (Fisher-Yates) para não repetir palavras na mesma resposta.
 */
function getFallbackWords(count = 5) {
  const pool = [...fallbackWords];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

module.exports = { getFallbackWords };
