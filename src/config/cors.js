// Origens liberadas quando ALLOWED_ORIGINS não está definida (desenvolvimento local)
const DEFAULT_ORIGINS = ['http://localhost:3000', 'http://127.0.0.1:3000'];

/**
 * Converte a lista de origens em regras de comparação.
 * Aceita "*" como curinga, útil para as prévias da Vercel:
 * https://english-words-web-*-fiap-ead8.vercel.app
 */
function parseOrigins(value) {
  const list = (value || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  return (list.length ? list : DEFAULT_ORIGINS).map((origin) => {
    if (!origin.includes('*')) return origin;
    const escaped = origin.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[a-z0-9-]+');
    return new RegExp(`^${escaped}$`, 'i');
  });
}

function isAllowed(origin, rules) {
  return rules.some((rule) => (rule instanceof RegExp ? rule.test(origin) : rule === origin));
}

function buildCorsOptions(allowedOrigins = process.env.ALLOWED_ORIGINS) {
  const rules = parseOrigins(allowedOrigins);

  return {
    origin(origin, callback) {
      // Sem header Origin: chamada servidor-a-servidor (rota /api/words do site), curl ou
      // acesso direto pela barra de endereço. O CORS só se aplica a navegadores.
      if (!origin) return callback(null, true);
      // Origem não liberada: a resposta sai sem os headers CORS e o navegador a bloqueia
      return callback(null, isAllowed(origin, rules));
    },
    methods: ['GET'],
    allowedHeaders: ['Content-Type'],
    // Permite que o navegador leia o header que indica a origem das palavras
    exposedHeaders: ['X-Words-Source'],
  };
}

module.exports = { buildCorsOptions, parseOrigins, isAllowed };
