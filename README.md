# English Words BFF

API (Backend for Frontend) que gera palavras em inglês para estudo de vocabulário. A cada chamada, devolve 5 palavras, cada uma com a explicação em português e uma frase de exemplo em inglês.

Projeto da disciplina **Front-end Engineering** do MBA FIAP (turma 11AOJR). Esta API é consumida pelo site [english-words-web](https://github.com/IgorSFerrazRM375303/english-words-web).

**URL pública da API:** https://english-words-bff.vercel.app

**Site que consome a API:** https://english-words-web-jet.vercel.app

## Integrantes

| Nome | RM |
|---|---|
| Igor da Silva Ferraz | RM375303 |
| Bruna Carla Pereira | RM374640 |
| Felipe Henrique de Albuquerque | RM373300 |

## Stack

| Tecnologia | Uso |
|---|---|
| Node.js 20+ e Express | Servidor e rotas |
| Google Gemini (`gemini-3.5-flash-lite`, com modelos de reserva) | Geração das palavras |
| Axios | Chamadas à API do Gemini |
| cors | Controle de origens que podem chamar a API pelo navegador |
| express-rate-limit | Proteção da cota do Gemini |
| dotenv | Variáveis de ambiente locais |
| Vercel | Hospedagem, com deploy automático a cada merge na `main` |

## Endpoints

### `GET /ask`

Retorna 5 palavras em inglês.

```bash
curl https://english-words-bff.vercel.app/ask
```

```json
[
  {
    "word": "deadline",
    "description": "Prazo limite estabelecido para a conclusão de uma tarefa ou projeto no trabalho.",
    "useCase": "I need to finish this report before the Friday deadline."
  },
  {
    "word": "network",
    "description": "Interagir com outras pessoas profissionais para trocar informações e desenvolver contatos de carreira.",
    "useCase": "Attending industry conferences is a great way to network with potential employers."
  }
]
```

| Campo | Conteúdo |
|---|---|
| `word` | Palavra em inglês |
| `description` | Explicação do significado, em português |
| `useCase` | Frase de exemplo em inglês |

O header `X-Words-Source` informa a origem das palavras: `gemini` ou `fallback` (lista fixa, veja [Resiliência](#resiliência)).

### `GET /health`

Status do serviço. Não entra no rate limit.

```json
{ "status": "ok", "timestamp": "2026-12-17T23:03:47.433Z" }
```

### `GET /`

Descrição da API e lista de endpoints.

## Arquitetura

```mermaid
flowchart LR
    U[Navegador] --> W[Site Next.js<br/>english-words-web]
    W -->|GET /ask| B[BFF Express<br/>Vercel]
    B -->|generateContent| G[Google Gemini]
    B -. falha ou limite .-> F[(Lista fixa<br/>30 palavras)]
```

```
src/
├── app.js                    # Express: CORS, rate limit e rotas
├── config/cors.js            # Regras de origem (ALLOWED_ORIGINS)
├── routes/ask.js             # GET /ask: Gemini com fallback
├── services/geminiService.js # Chamada ao Gemini com schema JSON
├── services/fallbackService.js
├── utils/validateWords.js    # Validação do formato das palavras
└── data/fallbackWords.json   # Lista fixa de reserva
```

## Decisões de arquitetura

### Gemini no lugar da OpenAI

O BFF de aula, [`jaisonschmidt/fiap-bff`](https://github.com/jaisonschmidt/fiap-bff), usa a OpenAI. Trocamos pelo Gemini porque ele tem uma faixa gratuita, e o contrato de `/ask` continuou o mesmo.

- **Formato garantido:** a chamada usa `responseSchema`, então o Gemini já responde em JSON no formato `[{ word, description, useCase }]`, sem texto solto para tratar.
- **Escolha do modelo:** testamos 5 chamadas por modelo. O `gemini-3.5-flash` falhou ou passou de 15 s em 3 das 5. O `gemini-3.5-flash-lite` respondeu nas 5, entre 4 s e 6 s. Os dois podem ser trocados por variável de ambiente.
- **Variedade:** cada chamada sorteia um tema (viagens, tecnologia, negócios...). Sem isso, 7 de 15 palavras se repetiam entre chamadas.

### Resiliência

A geração passa por até três níveis antes de desistir:

1. **Modelo principal** (`gemini-3.5-flash-lite`).
2. **Modelos de reserva**, em ordem: `gemini-3.1-flash-lite` e `gemini-flash-lite-latest`. São tentados quando o anterior responde com sobrecarga (503), limite de uso (429), erro do servidor, modelo indisponível, timeout ou resposta fora do formato. Chave inválida não troca de modelo, porque falharia em todos.
3. **Lista fixa:** se todos falharem, `/ask` responde com 5 palavras sorteadas de uma lista de 30. O site nunca fica sem conteúdo.

Cada tentativa tem até 8 s, e todas juntas até 18 s, abaixo dos 20 s que o site espera pela API.

**Por que os modelos de reserva:** no plano gratuito, o Gemini responde 503 ("alta demanda") com frequência. Em 17/12/2026, o modelo principal falhou em 2 de 5 chamadas, enquanto os dois modelos de reserva responderam 5 de 5, em cerca de 1,5 s.

**Efeito colateral:** a lista fixa precisa ser mantida no repositório, e, enquanto ela estiver em uso, as palavras se repetem com mais frequência.

### Rate limit

O limite é de 20 chamadas ao Gemini a cada 15 minutos por IP, para proteger a cota gratuita. O site chama a API pelo próprio servidor, então todos os usuários chegam com o mesmo IP. Por isso, quem passa do limite recebe a lista fixa em vez de erro 429.

### CORS

Só as origens listadas em `ALLOWED_ORIGINS` podem chamar a API pelo navegador. Chamadas sem header `Origin` (servidor do site, curl) continuam liberadas, já que o CORS só se aplica a navegadores.

## Como executar localmente

Pré-requisitos: Node.js 20 ou superior e uma chave do Gemini, gerada gratuitamente em [aistudio.google.com/apikey](https://aistudio.google.com/apikey).

```bash
git clone https://github.com/IgorSFerrazRM375303/english-words-bff.git
cd english-words-bff
npm install
cp .env.example .env   # preencha GEMINI_API_KEY
npm run dev            # reinicia ao salvar; ou npm start
```

A API sobe em http://localhost:3000. Para testar: `curl localhost:3000/ask`.

### Variáveis de ambiente

| Variável | Obrigatória | Padrão | Descrição |
|---|---|---|---|
| `GEMINI_API_KEY` | Sim | | Chave da API do Gemini |
| `ALLOWED_ORIGINS` | Não | `http://localhost:3000` | Origens liberadas no CORS, separadas por vírgula. Aceita `*` como curinga |
| `GEMINI_MODEL` | Não | `gemini-3.5-flash-lite` | Modelo principal do Gemini |
| `GEMINI_FALLBACK_MODELS` | Não | `gemini-3.1-flash-lite,gemini-flash-lite-latest` | Modelos de reserva, em ordem. `none` desliga |
| `GEMINI_THINKING_LEVEL` | Não | `minimal` | Nível de raciocínio do modelo |
| `GEMINI_ATTEMPT_TIMEOUT_MS` | Não | `8000` | Tempo máximo de cada tentativa |
| `GEMINI_TIMEOUT_MS` | Não | `18000` | Tempo máximo de todas as tentativas antes de usar a lista fixa |
| `RATE_LIMIT_MAX` | Não | `20` | Chamadas ao Gemini por IP a cada 15 minutos |
| `PORT` | Não | `3000` | Porta local |

O arquivo `.env` não vai para o repositório. Use o `.env.example` como modelo.

## Deploy na Vercel

A Vercel detecta o Express em `src/app.js` e o executa como função, sem `vercel.json`.

1. Na Vercel, clique em **Add New → Project** e importe este repositório do GitHub.
2. Em **Environment Variables**, cadastre `GEMINI_API_KEY` (marque como sensível) e `ALLOWED_ORIGINS` com a URL do site.
3. Clique em **Deploy**.

Depois disso, cada merge na `main` publica em produção, e cada Pull Request ganha um link de prévia.

Pela linha de comando, o equivalente é:

```bash
npx vercel link
npx vercel env add GEMINI_API_KEY production --sensitive
npx vercel env add ALLOWED_ORIGINS production
npx vercel deploy --prod
```

## Créditos

Baseado no tutorial [`jaisonschmidt/fiap-bff`](https://github.com/jaisonschmidt/fiap-bff), do professor Jaison Schmidt, a partir da branch `04-configure-rate-limit`.
