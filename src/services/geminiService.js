const axios = require('axios');
const { validateWords } = require('../utils/validateWords');

const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
// Flash Lite: nos testes respondeu sempre em ~5s; o Flash completo variou de 3s a mais de 30s
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
// "minimal" reduz ao mínimo o raciocínio interno do modelo, deixando a resposta mais rápida
const DEFAULT_THINKING_LEVEL = 'minimal';
const WORD_COUNT = 5;
// Acima disso a rota /ask desiste e usa a lista fixa de palavras
const DEFAULT_TIMEOUT_MS = 15000;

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

async function getWords() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY não configurada');
  }

  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const thinkingLevel = process.env.GEMINI_THINKING_LEVEL || DEFAULT_THINKING_LEVEL;
  const timeout = Number(process.env.GEMINI_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS;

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

module.exports = { getWords };
