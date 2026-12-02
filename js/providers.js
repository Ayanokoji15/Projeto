export const WEBLLM_MODELS = [
  { id: "Llama-3.2-1B-Instruct-q4f16_1-MLC", label: "Llama 3.2 1B — rápido e leve (~880 MB)" },
  { id: "Llama-3.2-3B-Instruct-q4f16_1-MLC", label: "Llama 3.2 3B — equilibrado (~1.7 GB)" },
  { id: "Qwen2.5-Coder-1.5B-Instruct-q4f16_1-MLC", label: "Qwen 2.5 Coder 1.5B — ótimo p/ código (~1 GB)" },
  { id: "Qwen2.5-Coder-7B-Instruct-q4f16_1-MLC", label: "Qwen 2.5 Coder 7B — melhor qualidade (~4.6 GB)" },
  { id: "Phi-3.5-mini-instruct-q4f16_1-MLC", label: "Phi 3.5 Mini — versátil (~1.9 GB)" },
  { id: "SmolLM2-1.7B-Instruct-q4f16_1-MLC", label: "SmolLM2 1.7B — mini (~980 MB)" },
];

export class WebLLMProvider {
  constructor(modelId, onProgress) {
    this.modelId = modelId;
    this.onProgress = onProgress;
    this.engine = null;
  }

  async init() {
    const webllm = await import("https://esm.run/@mlc-ai/web-llm");
    this.engine = await webllm.CreateMLCEngine(this.modelId, {
      initProgressCallback: (report) => {
        this.onProgress?.(report.progress ?? 0, report.text ?? "");
      },
    });
  }

  async chat(messages, onToken, signal) {
    if (!this.engine) {
      throw new Error(
        "O modelo ainda não terminou de carregar. Espera a barra do ⚡ Carregar modelo chegar em 100% antes de soltar o Swarm."
      );
    }
    const chunks = await this.engine.chat.completions.create({
      messages,
      stream: true,
      temperature: 0.6,
      max_tokens: 2048,
    });
    let full = "";
    for await (const chunk of chunks) {
      if (signal?.aborted) break;
      const delta = chunk.choices?.[0]?.delta?.content ?? "";
      if (delta) {
        full += delta;
        onToken?.(delta);
      }
    }
    return full;
  }
}

export class OpenAICompatProvider {
  constructor({ baseUrl, apiKey, model }) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.apiKey = apiKey || "";
    this.model = model;
  }

  async chat(messages, onToken, signal) {
    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}),
      },
      body: JSON.stringify({ model: this.model, messages, stream: true, temperature: 0.6 }),
    });
    if (!res.ok) {
      throw new Error(`Provedor respondeu ${res.status}: ${await res.text()}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let full = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split("\n\n");
      buffer = parts.pop() ?? "";
      for (const part of parts) {
        for (const line of part.split("\n")) {
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (payload === "[DONE]") continue;
          try {
            const delta = JSON.parse(payload).choices?.[0]?.delta?.content ?? "";
            if (delta) {
              full += delta;
              onToken?.(delta);
            }
          } catch {
          }
        }
      }
    }
    return full;
  }
}
