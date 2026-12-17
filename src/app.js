// Importa o pacote dotenv para carregar variáveis de ambiente do arquivo .env
require('dotenv').config();

// Importa o framework Express, que facilita a criação de servidores web em Node.js
const express = require('express');

// Importa o pacote express-rate-limit para limitar o número de requisições a uma rota
const rateLimit = require('express-rate-limit');

// Importa o pacote cors e as regras de origem definidas em 'config/cors.js'
const cors = require('cors');
const { buildCorsOptions } = require('./config/cors');

// Importa o roteador definido em 'routes/ask.js' e a lista fixa de palavras
const askRoute = require('./routes/ask');
const { getFallbackWords } = require('./services/fallbackService');

// Cria uma instância do Express
const app = express();

// Adiciona um middleware para interpretar requisições com corpo em JSON
app.use(express.json());

// Aplica o CORS: só as origens de ALLOWED_ORIGINS podem chamar o BFF pelo navegador
app.use(cors(buildCorsOptions()));

// Rota de saúde, antes do rate limit: verificações automáticas não consomem o limite
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Configura o rate limit para proteger a cota do Gemini.
// O site chama o BFF pelo próprio servidor, então todos os usuários chegam com o mesmo IP:
// em vez de responder 429 (o site ficaria sem palavras), quem passa do limite recebe a lista fixa.
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: Number(process.env.RATE_LIMIT_MAX) || 20, // Chamadas ao Gemini por IP na janela
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => {
    res.set('X-Words-Source', 'fallback').json(getFallbackWords());
  },
});

// Define a rota '/ask', com rate limit, que utiliza o roteador importado de 'routes/ask.js'
app.use('/ask', limiter, askRoute);

// Define a porta do servidor, usando a variável de ambiente PORT ou 3000 como padrão
const PORT = process.env.PORT || 3000;

// Inicia o servidor e exibe uma mensagem no console indicando em qual porta está rodando
app.listen(PORT, () => console.log(`BFF rodando na porta ${PORT}`));
