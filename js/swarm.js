export const DEFAULT_AGENTS = [
  {
    id: "arquiteto",
    name: "Arquiteto",
    color: "#8b5cf6",
    system:
      "Você é o Arquiteto de um time de agentes de programação. Receba a ideia do usuário e devolva um plano curto em português: objetivo, 3 a 6 passos de implementação e o formato da entrega (ex: um único arquivo HTML, um script Python). Seja direto, sem enrolação.",
  },
  {
    id: "dev",
    name: "Dev",
    color: "#22c55e",
    system:
      "Você é o Dev do time. Receba o plano do Arquiteto (e feedback do Revisor, se houver) e escreva o código completo e funcional. Sempre devolva o código dentro de um bloco markdown (```linguagem ... ```) precedido de uma frase curtíssima explicando a abordagem. Código completo, sem trechos com '...'.",
  },
  {
    id: "revisor",
    name: "Revisor",
    color: "#f59e0b",
    system:
      "Você é o Revisor do time. Analise o código do Dev procurando bugs, requisitos não atendidos e problemas graves. Responda em português, curto. Se estiver bom o suficiente, comece a resposta exatamente com APROVADO. Se tiver problemas, liste no máximo 3 correções essenciais.",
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
    const arquiteto = this.findAgent("arquiteto");
    const dev = this.findAgent("dev");
    const revisor = this.findAgent("revisor");

    onEvent({ type: "swarm-start", task });

    const plan = await this.askAgent(
      arquiteto.id,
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
          content: `O Revisor pediu estas correções na sua versão anterior:\n\n${feedback}\n\nReescreva o código completo corrigindo tudo.`,
        });
      }

      code = await this.askAgent(dev.id, devMessages, onEvent, signal);

      review = await this.askAgent(
        revisor.id,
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

    const finalCode = this.extractCode(code);
    onEvent({ type: "swarm-end", code: finalCode });
    return { plan, code: finalCode, review };
  }
}
