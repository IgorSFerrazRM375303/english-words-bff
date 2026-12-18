const axios = require('axios');
const { validateWords } = require('../utils/validateWords');

const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
// Flash Lite: nos testes respondeu sempre em ~5s; o Flash completo variou de 3s a mais de 30s
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
// Modelos tentados, em ordem, quando o principal está sobrecarregado ou fora do ar.
// Em 17/12/2026, com o principal respondendo 503 em 2 de 5 chamadas, estes responderam 5 de 5
const DEFAULT_FALLBACK_MODELS = ['gemini-3.1-flash-lite', 'gemini-flash-lite-latest'];
// "minimal" reduz ao mínimo o raciocínio interno do modelo, deixando a resposta mais rápida
const DEFAULT_THINKING_LEVEL = 'minimal';
const WORD_COUNT = 5;
// Tempo máximo de cada tentativa e de todas juntas. O total fica abaixo dos 20s que o site espera;
// acima disso a rota /ask desiste e usa a lista fixa de palavras
const DEFAULT_ATTEMPT_TIMEOUT_MS = 8000;
const DEFAULT_TOTAL_TIMEOUT_MS = 18000;
// Erros em que vale tentar outro modelo: limite de uso, sobrecarga, falha do servidor ou modelo
// indisponível. Chave inválida (400/401/403) falharia igual em qualquer modelo
const RETRYABLE_STATUS = new Set([404, 408, 429, 500, 502, 503, 504]);

const SYSTEM_INSTRUCTION =
  'Você é um professor de inglês para falantes de português do Brasil. ' +
  'Responda somente com conteúdo relacionado ao ensino de inglês.';

// Sem um tema sorteado, o modelo tende a repetir as mesmas palavras a cada chamada
const THEMES = [
  'trabalho e carreira', 'viagens', 'tecnologia', 'saúde e bem-estar', 'emoções e sentimentos',
  'natureza e meio ambiente', 'comida e culinária', 'negócios e finanças', 'esportes', 'artes e cultura',
  'relacionamentos', 'educação', 'cidade e transporte', 'ciência', 'expressões do dia a dia',
  'casa e família', 'compras e consumo', 'clima e estações', 'mídia e comunicação', 'direito e sociedade',
];

function buildPrompt() {
  const theme = THEMES[Math.floor(Math.random() * THEMES.length)];
  return (
    `Elabore ${WORD_COUNT} palavras distintas em inglês sobre o tema "${theme}", ` +
    'úteis para ampliar o vocabulário de um estudante de nível intermediário. ' +
    'Evite palavras muito básicas e varie as classes gramaticais. Para cada palavra, traga: ' +
    '"word" (a palavra em inglês), ' +
    '"description" (explicação do significado em português, em uma ou duas frases) e ' +
    '"useCase" (uma frase de exemplo em inglês usando a palavra).'
  );
}

// Schema que obriga o Gemini a responder no formato [{ word, description, useCase }]
const RESPONSE_SCHEMA = {
  type: 'ARRAY',
  minItems: WORD_COUNT,
  maxItems: WORD_COUNT,
  items: {
    type: 'OBJECT',
    properties: {
      word: { type: 'STRING' },
      description: { type: 'STRING' },
      useCase: { type: 'STRING' },
    },
    required: ['word', 'description', 'useCase'],
    propertyOrdering: ['word', 'description', 'useCase'],
  },
};

function getModels() {
  const primary = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  // Vazia ou ausente: usa os modelos padrão. "none": desliga a reserva
  const setting = (process.env.GEMINI_FALLBACK_MODELS || '').trim();
  const fallbacks =
    setting === ''
      ? DEFAULT_FALLBACK_MODELS
      : setting.toLowerCase() === 'none'
        ? []
        : setting.split(',').map((m) => m.trim()).filter(Boolean);
  // Remove repetidos mantendo a ordem (ex.: GEMINI_MODEL igual a um dos modelos de reserva)
  return [...new Set([primary, ...fallbacks])];
}

function isRetryable(err) {
  if (err.response) return RETRYABLE_STATUS.has(err.response.status);
  // Sem resposta HTTP: timeout, conexão recusada ou resposta fora do formato
  return true;
}

function describeError(err) {
  const status = err.response?.status;
  const detail = (err.response?.data?.error?.message || err.message).replace(/\.+$/, '');
  return `${status ? `HTTP ${status}: ` : ''}${detail}`;
}

/**
 * Busca palavras no Gemini, tentando os modelos em ordem até um responder.
 * Lança o último erro se todos falharem; a rota /ask então usa a lista fixa.
 */
async function getWords() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY não configurada');
  }

  const attemptTimeout = Number(process.env.GEMINI_ATTEMPT_TIMEOUT_MS) || DEFAULT_ATTEMPT_TIMEOUT_MS;
  const totalTimeout = Number(process.env.GEMINI_TIMEOUT_MS) || DEFAULT_TOTAL_TIMEOUT_MS;
  const deadline = Date.now() + totalTimeout;
  const models = getModels();

  let lastError;
  for (const [index, model] of models.entries()) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;

    try {
      const words = await callModel(model, apiKey, Math.min(attemptTimeout, remaining));
      if (index > 0) console.warn(`[gemini] Respondido pelo modelo de reserva ${model}`);
      return words;
    } catch (err) {
      lastError = err;
      const next = models[index + 1];
      if (!next || !isRetryable(err)) break;
      console.warn(`[gemini] ${model} falhou (${describeError(err)}). Tentando ${next}`);
    }
  }
  throw lastError ?? new Error('Tempo esgotado antes de consultar o Gemini');
}

async function callModel(model, apiKey, timeout) {
  const thinkingLevel = process.env.GEMINI_THINKING_LEVEL || DEFAULT_THINKING_LEVEL;

  const response = await axios.post(
    `${GEMINI_API_URL}/${model}:generateContent`,
    {
      systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
      contents: [{ role: 'user', parts: [{ text: buildPrompt() }] }],
      generationConfig: {
        temperature: 1,
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
        thinkingConfig: { thinkingLevel },
      },
    },
    {
      headers: { 'x-goog-api-key': apiKey },
      timeout,
    }
  );

  const text = response.data?.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || '')
    .join('')
    .trim();

  if (!text) {
    throw new Error('Resposta vazia do Gemini');
  }

  return validateWords(JSON.parse(text)).slice(0, WORD_COUNT);
}

module.exports = { getWords, getModels, isRetryable };
