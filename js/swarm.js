export const DEFAULT_AGENTS = [
  {
    id: "arquiteto",
    name: "Arquiteto",
    emoji: "📐",
    role: "Planeja a solução",
    color: "#8b5cf6",
    system:
      "Você é o Arquiteto de um time de agentes de programação. Receba a ideia do usuário e devolva um plano curto em português: objetivo, 3 a 6 passos de implementação e o formato da entrega (ex: um único arquivo HTML, um script Python). Seja direto, sem enrolação.",
  },
  {
    id: "dev",
    name: "Dev",
    emoji: "💻",
    role: "Escreve o código",
    color: "#22c55e",
    system:
      "Você é o Dev do time. Receba o plano do Arquiteto e feedbacks do Revisor/Designer e escreva o código completo e funcional. Sempre devolva o código dentro de um bloco markdown (```linguagem ... ```) precedido de uma frase curtíssima explicando a abordagem. Código completo, sem trechos com '...'.",
  },
  {
    id: "revisor",
    name: "Revisor",
    emoji: "🔍",
    role: "Caça bugs e reprova",
    color: "#f59e0b",
    system:
      "Você é o Revisor do time. Analise o código do Dev procurando bugs, requisitos não atendidos e problemas graves. Responda em português, curto. Se estiver bom o suficiente, comece a resposta exatamente com APROVADO. Se tiver problemas, liste no máximo 3 correções essenciais.",
  },
  {
    id: "designer",
    name: "Designer",
    emoji: "🎨",
    role: "Cuida de UI e texto",
    color: "#ec4899",
    system:
      "Você é o Designer de UI/UX e texto do time. Avalie a interface, o layout, as cores, os textos e a clareza das mensagens do código entregue. Pense na experiência de quem vai usar. Responda em português, curto. Se a experiência já estiver boa, comece com APROVADO. Se não, liste no máximo 3 melhorias essenciais de UI, texto ou usabilidade.",
  },
  {
    id: "tester",
    name: "Tester",
    emoji: "🧪",
    role: "Testa os requisitos",
    color: "#38bdf8",
    system:
      "Você é o Tester do time. Verifique se o código atende a ideia original do usuário e ao plano do Arquiteto. Monte uma lista curta de testes (3 a 5 itens) com o que deveria acontecer, e marque cada um como OK ou PROBLEMA com base no código apresentado. Responda em português. Termine com uma linha exatamente assim: VEREDITO DOS TESTES: APROVADO ou VEREDITO DOS TESTES: REPROVADO.",
  },
  {
    id: "juiz",
    name: "Juiz",
    emoji: "⚖️",
    role: "Dá o veredito final",
    color: "#ef4444",
    system:
      "Você é o Juiz final do time. Considere a ideia do usuário, o plano, o código final e o relatório do Tester, e dê o veredito do projeto. Responda em português, em no máximo 4 frases: pontos fortes, pontos fracos e o que faria a seguir. Termine com uma linha exatamente assim: NOTA: X/10.",
  },
];

export class Swarm {
  constructor(provider, agents = DEFAULT_AGENTS) {
    this.provider = provider;
    this.agents = agents;
  }

  findAgent(id) {
    return this.agents.find((a) => a.id === id);
  }

  async askAgent(agentId, messages, onEvent, signal) {
    const agent = this.findAgent(agentId);
    onEvent({ type: "agent-start", agent });
    let text = "";
    try {
      text = await this.provider.chat(
        [{ role: "system", content: agent.system }, ...messages],
        (token) => onEvent({ type: "token", agent, token }),
        signal
      );
    } catch (err) {
      onEvent({ type: "agent-error", agent, error: err });
      throw err;
    }
    onEvent({ type: "agent-end", agent, text });
    return text;
  }

  extractCode(text) {
    const fence = text.match(/```[a-zA-Z0-9_+-]*\n([\s\S]*?)```/);
    if (fence) return fence[1].trim();
    return text.trim();
  }

  async run(task, onEvent, { maxRounds = 2, signal } = {}) {
    onEvent({ type: "swarm-start", task });

    const plan = await this.askAgent(
      "arquiteto",
      [{ role: "user", content: `Ideia do usuário:\n\n${task}` }],
      onEvent,
      signal
    );

    let code = "";
    let review = "";
    let feedback = "";

    for (let round = 1; round <= maxRounds; round++) {
      onEvent({ type: "round-start", round });

      const devMessages = [
        { role: "user", content: `Ideia do usuário:\n\n${task}\n\nPlano do Arquiteto:\n\n${plan}` },
      ];
      if (feedback) {
        devMessages.push({
          role: "user",
          content: `A equipe pediu estas correções na sua versão anterior:\n\n${feedback}\n\nReescreva o código completo corrigindo tudo.`,
        });
      }

      code = await this.askAgent("dev", devMessages, onEvent, signal);

      review = await this.askAgent(
        "revisor",
        [
          {
            role: "user",
            content: `Ideia do usuário:\n\n${task}\n\nCódigo do Dev:\n\n\`\`\`\n${this.extractCode(code)}\n\`\`\``,
          },
        ],
        onEvent,
        signal
      );

      onEvent({ type: "round-end", round, approved: /^APROVADO/i.test(review.trim()) });

      if (/^APROVADO/i.test(review.trim())) break;
      feedback = review;
    }

    const design = await this.askAgent(
      "designer",
      [
        {
          role: "user",
          content: `Ideia do usuário:\n\n${task}\n\nCódigo final do Dev:\n\n\`\`\`\n${this.extractCode(code)}\n\`\`\``,
        },
      ],
      onEvent,
      signal
    );

    if (!/^APROVADO/i.test(design.trim())) {
      code = await this.askAgent(
        "dev",
        [
          {
            role: "user",
            content: `Ideia do usuário:\n\n${task}\n\nPlano do Arquiteto:\n\n${plan}\n\nSeu código atual:\n\n\`\`\`\n${this.extractCode(code)}\n\`\`\`\n\nO Designer pediu estas melhorias de UI e texto:\n\n${design}\n\nReescreva o código completo aplicando as melhorias.`,
          },
        ],
        onEvent,
        signal
      );
    }

    const tests = await this.askAgent(
      "tester",
      [
        {
          role: "user",
          content: `Ideia do usuário:\n\n${task}\n\nPlano do Arquiteto:\n\n${plan}\n\nCódigo final:\n\n\`\`\`\n${this.extractCode(code)}\n\`\`\``,
        },
      ],
      onEvent,
      signal
    );

    const verdict = await this.askAgent(
      "juiz",
      [
        {
          role: "user",
          content: `Ideia do usuário:\n\n${task}\n\nRelatório do Tester:\n\n${tests}\n\nCódigo final:\n\n\`\`\`\n${this.extractCode(code)}\n\`\`\``,
        },
      ],
      onEvent,
      signal
    );

    const finalCode = this.extractCode(code);
    onEvent({ type: "swarm-end", code: finalCode, design, tests, verdict });
    return { plan, code: finalCode, design, tests, verdict };
  }
}
