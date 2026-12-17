"use strict";

const { el, card, row } = require("./ui.js");
const { safe } = require("../utils/error-handler.js");
const { formatBytes, formatNumber } = require("../utils/format.js");
const { runDiagnostics } = require("../core/diagnostics.js");
const logger = require("../utils/logger.js");

// Ultimo resultado em memoria (um unico objeto pequeno). Evita refazer o diagnostico a cada troca de aba.
let lastReport = null;

function text(v) {
  return v === null || v === undefined || v === "" ? "indisponível" : String(v);
}

function renderReport(container, report) {
  while (container.firstChild) container.removeChild(container.firstChild);
  const s = report.system;

  const pc = card("Computador");
  if (!s.available) {
    pc.appendChild(el("div", "warn", "O módulo de sistema do UXP não está acessível."));
  } else {
    pc.appendChild(row("Sistema", text(s.platform) + " " + text(s.release) + " (" + text(s.arch) + ")"));
    pc.appendChild(row("RAM total", formatBytes(s.totalMem)));
    pc.appendChild(row("RAM livre agora", formatBytes(s.freeMem)));
    pc.appendChild(row("Processador", text(s.cpuModel)));
    pc.appendChild(row("Núcleos lógicos", formatNumber(s.cpuLogicalCores)));
  }
  container.appendChild(pc);

  const pr = card("Preferências de desempenho");
  if (!report.prefs.available) {
    pr.appendChild(el("div", "warn", "Preferências não acessíveis nesta versão."));
  } else {
    pr.appendChild(row("RAM máxima do Photoshop", formatNumber(report.prefs.maxRAMuse, "%")));
    pr.appendChild(row("Níveis de cache de imagem", formatNumber(report.prefs.imageCacheLevels)));
    pr.appendChild(row("Estados de histórico", formatNumber(report.prefs.numberOfHistoryStates)));
  }
  container.appendChild(pr);

  const dc = card("Documentos abertos (" + report.docs.length + ")");
  if (!report.docsAvailable) {
    dc.appendChild(el("div", "warn", "Lista de documentos não acessível."));
  } else if (report.docs.length === 0) {
    dc.appendChild(el("div", "muted", "Nenhum documento aberto."));
  } else {
    report.docs.forEach((d) => {
      const box = el("div", "card");
      box.appendChild(el("h3", null, text(d.name)));
      box.appendChild(row("Dimensões", d.width !== null && d.height !== null ? d.width + " × " + d.height + " px" : "indisponível"));
      box.appendChild(row("Megapixels", d.megapixels !== null ? d.megapixels.toFixed(1) + " MP" : "indisponível"));
      box.appendChild(row("Resolução", formatNumber(d.resolution, " ppi")));
      box.appendChild(row("Modo e bits", text(d.modeRaw) + " / " + text(d.bitsRaw)));
      box.appendChild(row("Camadas (topo)", formatNumber(d.topLevelLayers)));
      box.appendChild(row("Estimativa/camada*", d.estimatedLayerBytes !== null ? formatBytes(d.estimatedLayerBytes) : "indisponível"));
      dc.appendChild(box);
    });
    dc.appendChild(el("div", "muted", "* Cálculo: largura × altura × canais × bytes por canal, sem canal alfa. É uma estimativa, não o uso real de memória."));
  }
  container.appendChild(dc);

  const rc = card("Recomendações");
  report.recommendations.forEach((r) => {
    rc.appendChild(el("div", r.level === "warn" ? "warn" : "", (r.level === "warn" ? "Atenção: " : "Dica: ") + r.text));
    rc.appendChild(el("div", null, " "));
  });
  container.appendChild(rc);

  const un = card("Não disponível pelo UXP");
  report.unavailable.forEach((t) => un.appendChild(el("div", "muted", "• " + t)));
  un.appendChild(el("div", "muted", "O UXP não os lê. Veja-os na aba Monitor > \"Coletar dados do Windows\" (componente auxiliar, sob sua permissão)."));
  container.appendChild(un);

  container.appendChild(el("div", "muted", "Gerado às " + report.time.slice(11, 19) + " (UTC). Nenhuma configuração foi alterada."));
}

function render() {
  const root = el("div");
  root.appendChild(el("h2", null, "Diagnóstico"));
  const btn = el("button", "", "Executar diagnóstico");
  const results = el("div");
  root.appendChild(btn);
  root.appendChild(el("div", null, " "));
  root.appendChild(results);

  function run() {
    return safe("diagnóstico", () => {
      lastReport = runDiagnostics();
      renderReport(results, lastReport);
      logger.info("Diagnóstico executado.");
    });
  }

  btn.addEventListener("click", run);
  if (lastReport) {
    renderReport(results, lastReport);
  } else {
    run(); // primeira abertura: roda uma vez
  }
  return root;
}

module.exports = { render };
