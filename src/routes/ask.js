const express = require('express');
const router = express.Router();
const { getWords } = require('../services/geminiService');
const { getFallbackWords } = require('../services/fallbackService');

// Header que informa de onde vieram as palavras: "gemini" ou "fallback"
const SOURCE_HEADER = 'X-Words-Source';

router.get('/', async (req, res) => {
  try {
    const words = await getWords();
    res.set(SOURCE_HEADER, 'gemini').json(words);
  } catch (err) {
    // Loga só status e mensagem: o objeto de erro do axios traz os headers, inclusive a chave
    const status = err.response?.status;
    const detail = (err.response?.data?.error?.message || err.message).replace(/\.+$/, '');
    console.error(
      `[ask] Falha ao consultar o Gemini${status ? ` (HTTP ${status})` : ''}: ${detail}. Usando a lista fixa.`
    );
    res.set(SOURCE_HEADER, 'fallback').json(getFallbackWords());
  }
});

module.exports = router;
