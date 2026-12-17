const express = require('express');
const router = express.Router();
const { getWords } = require('../services/geminiService');

router.get('/', async (req, res) => {
  try {
    const words = await getWords();
    res.json(words);
  } catch (err) {
    // Loga só status e mensagem: o objeto de erro do axios traz os headers, inclusive a chave
    const status = err.response?.status;
    const detail = err.response?.data?.error?.message || err.message;
    console.error(`[ask] Falha ao consultar o Gemini${status ? ` (HTTP ${status})` : ''}: ${detail}`);
    res.status(500).json({ error: 'Erro ao consultar o Gemini' });
  }
});

module.exports = router;
