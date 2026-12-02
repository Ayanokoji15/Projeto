# 🐝 VibeSwarm

Vibe coding **100% grátis e 100% web**: um swarm de agentes de IA (Arquiteto → Dev → Revisor) que roda **inteiro dentro do seu navegador**, sem API paga e sem instalar absolutamente nada.

## Como funciona

- O modelo de linguagem é baixado **uma única vez** e fica em cache no navegador (WebLLM + WebGPU). Depois disso, funciona até offline.
- O **Swarm** orquestra 6 agentes que passam o bastão:
  1. **Arquiteto** — transforma sua ideia em plano.
  2. **Dev** — escreve o código completo.
  3. **Revisor** — critica; se não aprovar, manda o Dev corrigir (até 2 rodadas).
  4. **Designer** — avalia UI, layout, cores e textos; pede melhorias ao Dev quando precisa.
  5. **Tester** — monta testes, verifica os requisitos e aprova ou reprova.
  6. **Juiz** — dá o veredito final com nota de 0 a 10.
- O código final aparece num painel próprio, com botões de copiar e baixar, e a nota do Juiz fica visível na timeline.

## Rodando localmente

Precisa só de um servidor estático (por causa dos módulos ES):

```bash
cd vibeswarm
npx serve .
# ou
python3 -m http.server 8000
```

Abra `http://localhost:8000` no **Chrome ou Edge atualizado** (WebGPU é obrigatório).

## Deploy grátis

- **GitHub Pages**: o repo já inclui o workflow `.github/workflows/deploy-pages.yml`. Basta ativar em **Settings → Pages → Source: GitHub Actions** e cada push na `main` publica o site automaticamente em `https://<usuario>.github.io/<repo>/`.
- Também funciona em Netlify / Vercel / Cloudflare Pages sem configuração (site estático puro).

## Conectores opcionais (outras IAs)

O app funciona sozinho com o modelo local do navegador. Mas, se você quiser misturar outras IAs — Gemini (endpoint compatível), Groq, DeepSeek, OpenRouter etc. — clique em **⚙️ Conectores** e informe:

- Base URL compatível com OpenAI (ex: `https://api.groq.com/openai/v1`)
- Nome do modelo (ex: `llama-3.3-70b-versatile`, `deepseek-chat`)
- API key do provedor

A chave fica salva **só no seu navegador** (localStorage) e vai direto pro provedor — o app não tem servidor.

## Requisitos

- Navegador com WebGPU (Chrome/Edge 113+; no Firefox/Safari ainda não roda)
- ~1–5 GB de espaço em cache para o modelo escolhido

## Estrutura

```
vibeswarm/
├── index.html        # interface
├── styles.css        # tema escuro
└── js/
    ├── providers.js  # WebLLM (navegador) + conector OpenAI-compat (SSE streaming)
    ├── swarm.js      # orquestrador: 6 agentes com handoff, loop de revisão e veredito
    └── app.js        # UI, timeline de eventos e código final
```
