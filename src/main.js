"use strict";

const logger = require("./utils/logger.js");
const errors = require("./utils/error-handler.js");
const { createNavigation } = require("./components/navigation.js");
const dashboard = require("./components/dashboard.js");
const placeholder = require("./components/placeholder-panel.js");
const diagnosticsPanel = require("./components/diagnostics-panel.js");
const optimizationPanel = require("./components/optimization-panel.js");
const cleanupPanel = require("./components/cleanup-panel.js");
const monitorPanel = require("./components/monitor-panel.js");
const settingsPanel = require("./components/settings-panel.js");

const sections = [
  { id: "inicio", label: "Início", render: dashboard.render },
  { id: "diagnostico", label: "Diagnóstico", render: diagnosticsPanel.render },
  { id: "otimizacao", label: "Otimização", render: optimizationPanel.render },
  { id: "limpeza", label: "Limpeza", render: cleanupPanel.render },
  { id: "monitoramento", label: "Monitor", render: monitorPanel.render, dispose: monitorPanel.dispose },
  { id: "configuracoes", label: "Config.", render: settingsPanel.render }
];

function start() {
  const nav = document.getElementById("nav");
  const view = document.getElementById("view");
  errors.setBanner(document.getElementById("banner"));
  errors.installGlobalHandlers();

  const navigation = createNavigation(nav, view, sections);
  navigation.show("inicio");
  logger.info("Painel iniciado.");

  // Ponto de extensao: tarefas futuras devem ser encerradas em hide().
  try {
    require("uxp").entrypoints.setup({
      panels: {
        ppmPanel: {
          show() {
            logger.info("Painel exibido.");
            if (navigation.current() === "monitoramento") navigation.refresh();
          },
          hide() {
            logger.info("Painel oculto.");
            navigation.dispose(); // encerra timers da secao ativa
          }
        }
      }
    });
  } catch (e) {
    logger.warn("entrypoints.setup indisponível: " + (e && e.message));
  }
}

try {
  start();
} catch (err) {
  errors.handleError("inicialização", err);
}
