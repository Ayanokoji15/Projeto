import { WEBLLM_MODELS, WebLLMProvider, OpenAICompatProvider } from "./providers.js";
import { Swarm, DEFAULT_AGENTS } from "./swarm.js";

const $ = (id) => document.getElementById(id);

const els = {
  modelSelect: $("model-select"),
  loadModel: $("btn-load-model"),
  progress: $("model-progress"),
  progressFill: $("progress-fill"),
  progressText: $("progress-text"),
  modelStatus: $("model-status"),
  taskInput: $("task-input"),
  run: $("btn-run"),
  stop: $("btn-stop"),
  agentList: $("agent-list"),
  timeline: $("timeline"),
  statRounds: $("stat-rounds"),
  statTokens: $("stat-tokens"),
  statNota: $("stat-nota"),
  codeOutput: $("code-output"),
  codeEmpty: $("code-empty"),
  copy: $("btn-copy"),
  download: $("btn-download"),
  settings: $("btn-settings"),
  dialog: $("settings-dialog"),
  cfgBaseUrl: $("cfg-baseurl"),
  cfgModel: $("cfg-model"),
  cfgKey: $("cfg-key"),
  cfgSave: $("cfg-save"),
  cfgCancel: $("cfg-cancel"),
};

const state = {
  provider: null,
  ready: false,
  running: false,
  controller: null,
  tokens: 0,
  rounds: 0,
  finalCode: "",
};

function renderAgentList() {
  els.agentList.innerHTML = "";
  for (const agent of DEFAULT_AGENTS) {
    const li = document.createElement("li");
    const emoji = document.createElement("span");
    emoji.className = "agent-emoji";
    emoji.style.background = `${agent.color}22`;
    emoji.style.border = `1px solid ${agent.color}55`;
    emoji.textContent = agent.emoji ?? "🤖";
    const info = document.createElement("div");
    info.className = "agent-info";
    const name = document.createElement("span");
    name.className = "agent-name";
    name.textContent = agent.name;
    const role = document.createElement("span");
    role.className = "agent-role";
    role.textContent = agent.role ?? "";
    info.append(name, role);
    li.append(emoji, info);
    els.agentList.appendChild(li);
  }
}

function addEntry(agent, tag) {
  const entry = document.createElement("div");
  entry.className = "entry";
  entry.style.setProperty("--agent-color", agent.color);

  const head = document.createElement("div");
  head.className = "entry-head";
  const emoji = document.createElement("span");
  emoji.className = "entry-emoji";
  emoji.textContent = agent.emoji ?? "🤖";
  const name = document.createElement("span");
  name.textContent = agent.name;
  const roleTag = document.createElement("span");
  roleTag.className = "role-tag";
  roleTag.textContent = tag;
  head.append(emoji, name, roleTag);

  const body = document.createElement("div");
  body.className = "entry-body";
  entry.append(head, body);
  els.timeline.appendChild(entry);
  els.timeline.scrollTop = els.timeline.scrollHeight;
  return body;
}

function setFinalCode(code) {
  state.finalCode = code;
  els.codeOutput.classList.remove("hidden");
  els.codeEmpty.classList.add("hidden");
  els.codeOutput.querySelector("code").textContent = code;
  els.copy.disabled = false;
  els.download.disabled = false;
}

function loadConfig() {
  try {
    return JSON.parse(localStorage.getItem("vibeswarm.connector") || "{}");
  } catch {
    return {};
  }
}

function saveConfig(cfg) {
  localStorage.setItem("vibeswarm.connector", JSON.stringify(cfg));
}

async function loadModel() {
  const modelId = els.modelSelect.value;
  els.loadModel.disabled = true;
  state.ready = false;
  els.run.disabled = true;
  els.progress.classList.remove("hidden");
  els.modelStatus.textContent = "Baixando/carregando modelo…";

  state.provider = new WebLLMProvider(modelId, (progress, text) => {
    els.progressFill.style.width = `${Math.round(progress * 100)}%`;
    els.progressText.textContent = text;
  });

  try {
    await state.provider.init();
    state.ready = true;
    els.modelStatus.textContent = `✅ ${modelId} pronto (roda no seu navegador).`;
    els.progress.classList.add("hidden");
    els.run.disabled = false;
  } catch (err) {
    els.modelStatus.textContent = `❌ Falhou: ${err.message}. Use Chrome/Edge atualizado com WebGPU habilitado.`;
    els.loadModel.disabled = false;
  }
}

async function runSwarm() {
  const task = els.taskInput.value.trim();
  if (!task || state.running) return;

  const cfg = loadConfig();
  const usingConnector = Boolean(cfg.baseUrl && cfg.model);

  if (!state.ready && !usingConnector) {
    els.timeline.innerHTML = "";
    const body = addEntry(
      { name: "Swarm", color: "#f59e0b", emoji: "🐝" },
      "modelo não carregado"
    );
    body.textContent =
      "Carrega um modelo primeiro: escolhe na lista e clica em ⚡ Carregar modelo. Quando a barra chegar em 100%, solta o Swarm! 🚀";
    return;
  }

  state.running = true;
  state.tokens = 0;
  state.rounds = 0;
  state.controller = new AbortController();
  els.run.disabled = true;
  els.stop.classList.remove("hidden");
  els.timeline.innerHTML = "";
  els.statRounds.textContent = "Rodadas: 0";
  els.statTokens.textContent = "Tokens: 0";
  els.statNota.classList.add("hidden");

  let provider = state.provider;
  if (usingConnector) {
    provider = new OpenAICompatProvider(cfg);
    addEntry(
      { name: "Conector", color: "#38bdf8", emoji: "🔌" },
      "usando IA externa em vez do modelo local"
    );
  }

  const swarm = new Swarm(provider);

  const openBodies = new Map();

  try {
    await swarm.run(task, (event) => {
      if (event.type === "agent-start") {
        const body = addEntry(event.agent, "pensando…");
        openBodies.set(event.agent.id, { body, text: "" });
      } else if (event.type === "token") {
        const slot = openBodies.get(event.agent.id);
        if (slot) {
          slot.text += event.token;
          slot.body.textContent = slot.text;
          els.timeline.scrollTop = els.timeline.scrollHeight;
          state.tokens += 1;
          els.statTokens.textContent = `Tokens: ${state.tokens}`;
        }
      } else if (event.type === "round-start") {
        state.rounds = event.round;
        els.statRounds.textContent = `Rodadas: ${event.round}`;
      } else if (event.type === "agent-error") {
        const body = addEntry(event.agent, "erro");
        body.textContent = `❌ ${event.error.message}`;
      } else if (event.type === "swarm-end") {
        setFinalCode(event.code);
        const nota = (event.verdict || "").match(/NOTA:\s*(\d+([.,]\d+)?)\s*\/?\s*10/i);
        if (nota) {
          els.statNota.textContent = `Nota: ${nota[1].replace(",", ".")}/10`;
          els.statNota.classList.remove("hidden");
        }
      }
    }, { signal: state.controller.signal, maxRounds: 2 });
  } catch (err) {
    if (err.name !== "AbortError") {
      const body = addEntry({ name: "Swarm", color: "#ef4444", emoji: "🐝" }, "falhou");
      body.textContent = `❌ ${err.message}`;
    }
  }

  state.running = false;
  els.run.disabled = false;
  els.stop.classList.add("hidden");
}

function init() {
  for (const model of WEBLLM_MODELS) {
    const option = document.createElement("option");
    option.value = model.id;
    option.textContent = model.label;
    els.modelSelect.appendChild(option);
  }
  renderAgentList();

  els.loadModel.addEventListener("click", loadModel);
  els.run.addEventListener("click", runSwarm);
  els.stop.addEventListener("click", () => state.controller?.abort());
  els.copy.addEventListener("click", async () => {
    await navigator.clipboard.writeText(state.finalCode);
    els.copy.textContent = "Copiado!";
    setTimeout(() => (els.copy.textContent = "Copiar"), 1500);
  });
  els.download.addEventListener("click", () => {
    const blob = new Blob([state.finalCode], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "vibeswarm-output.txt";
    a.click();
    URL.revokeObjectURL(url);
  });

  els.settings.addEventListener("click", () => {
    const cfg = loadConfig();
    els.cfgBaseUrl.value = cfg.baseUrl || "";
    els.cfgModel.value = cfg.model || "";
    els.cfgKey.value = cfg.apiKey || "";
    els.dialog.showModal();
  });
  els.cfgCancel.addEventListener("click", () => els.dialog.close());
  els.cfgSave.addEventListener("click", () => {
    saveConfig({
      baseUrl: els.cfgBaseUrl.value.trim(),
      model: els.cfgModel.value.trim(),
      apiKey: els.cfgKey.value.trim(),
    });
    els.dialog.close();
  });
}

init();
