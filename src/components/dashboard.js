"use strict";

const { el, card, row } = require("./ui.js");
const { getHostInfo, MIN_PHOTOSHOP_VERSION } = require("../services/photoshop-service.js");
const logger = require("../utils/logger.js");
const quickPanel = require("./quick-panel.js");

function render() {
  const root = el("div");
  root.appendChild(el("h2", null, "Início"));

  const info = getHostInfo();
  const env = card("Ambiente");
  env.appendChild(row("Aplicativo", info.appName || "não identificado"));
  env.appendChild(row("Versão do Photoshop", info.appVersion || "não identificada"));
  env.appendChild(row("Versão do UXP", info.uxpVersion || "não identificada"));
  env.appendChild(row("Versão do plugin", info.pluginVersion || "não identificada"));
  if (info.supported === true) {
    env.appendChild(row("Compatibilidade", "compatível (mínimo " + MIN_PHOTOSHOP_VERSION + ")", "ok"));
  } else if (info.supported === false) {
    env.appendChild(row("Compatibilidade", "versão abaixo do mínimo " + MIN_PHOTOSHOP_VERSION, "warn"));
  } else {
    env.appendChild(row("Compatibilidade", "não foi possível verificar", "warn"));
  }
  root.appendChild(env);
  root.appendChild(quickPanel.render());

  const status = card("Estado do projeto");
  status.appendChild(el("div", "muted",
    "Ativos: diagnóstico, perfis de otimização, limpeza (memória; rascunhos em teste) e monitor de RAM do sistema. Otimização rápida disponível acima. " +
    "Nenhum dado de desempenho é exibido enquanto não for lido de fonte real."));
  root.appendChild(status);

  const logs = card("Registro interno");
  const box = el("div", "logbox");
  const entries = logger.getEntries().slice(-10);
  if (entries.length === 0) {
    box.appendChild(el("div", "muted", "Sem eventos."));
  } else {
    entries.forEach((e) => box.appendChild(el("div", null, e.time.slice(11, 19) + " " + e.level + " " + e.message)));
  }
  logs.appendChild(box);
  root.appendChild(logs);

  return root;
}

module.exports = { render };
