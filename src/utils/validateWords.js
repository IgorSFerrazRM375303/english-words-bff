const FIELDS = ['word', 'description', 'useCase'];

function isFilledString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Valida e normaliza a lista de palavras no formato [{ word, description, useCase }].
 * Descarta itens incompletos, campos extras e palavras repetidas.
 * Lança erro se a entrada não for um array ou se nenhum item for válido.
 */
function validateWords(data) {
  if (!Array.isArray(data)) {
    throw new Error('Resposta não é um array');
  }

  const seen = new Set();
  const words = [];

  for (const item of data) {
    if (!item || typeof item !== 'object') continue;
    if (!FIELDS.every((field) => isFilledString(item[field]))) continue;

    const key = item.word.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    words.push({
      word: item.word.trim(),
      description: item.description.trim(),
      useCase: item.useCase.trim(),
    });
  }

  if (words.length === 0) {
    throw new Error('Nenhuma palavra válida na resposta');
  }

  return words;
}

module.exports = { validateWords };
