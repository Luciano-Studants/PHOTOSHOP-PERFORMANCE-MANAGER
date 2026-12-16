"use strict";

const { el, card } = require("./ui.js");
const { safe } = require("../utils/error-handler.js");
const { buildQuickPlan, runQuick } = require("../core/quick.js");
const { deps, settings } = require("../core/runtime.js");
const { getPerformancePreferences, getOpenDocuments, countHistoryStates } = require("../services/photoshop-service.js");
const { getSystemInfo } = require("../services/system-service.js");
const { analyzeDocument } = require("../core/diagnostics.js");
const logger = require("../utils/logger.js");

function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }

const STATUS = { ok: ["ok", "feito"], falhou: ["warn", "falhou"], "nao-autorizada": ["muted", "não executada"] };

function render() {
  const root = el("div");
  const c = card("Otimização rápida");
  c.appendChild(el("div", "muted", "Analisa o que dá para melhorar agora e mostra as opções. Só roda o que você marcar e confirmar; nada destrutivo vem marcado."));
  const start = el("button", "", "Analisar");
  c.appendChild(el("div", null, " "));
  c.appendChild(start);
  root.appendChild(c);
  const body = el("div");
  root.appendChild(body);

  start.addEventListener("click", () => safe("otimização rápida", async () => {
    clear(body);
    let state = null;
    let storageOk = true;
    try { state = await settings.load(); } catch (e) { storageOk = false; }
    const docs = getOpenDocuments().documents.map(analyzeDocument);
    const ctx = {
      prefs: getPerformancePreferences(),
      sys: getSystemInfo(),
      docs,
      historyCount: await countHistoryStates(),
      storageOk: storageOk && state !== null
    };
    const plan = buildQuickPlan(ctx);
    const picks = {};
    const pc = card("O que pode ser feito agora");
    if (!plan.actions.length) pc.appendChild(el("div", "muted", "Nenhuma operação disponível."));
    plan.actions.forEach((a) => {
      picks[a.id] = a.preselected;
      const lab = el("label", null, " " + a.label);
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = a.preselected;
      cb.addEventListener("change", () => { picks[a.id] = cb.checked; });
      lab.insertBefore(cb, lab.firstChild);
      pc.appendChild(lab);
      a.detail.forEach((d) => pc.appendChild(el("div", a.destructive ? "warn" : "muted", d)));
      pc.appendChild(el("div", null, " "));
    });
    const run = el("button", "", "Executar selecionadas…");
    if (!plan.actions.length) run.setAttribute("disabled", "disabled");
    pc.appendChild(run);
    body.appendChild(pc);

    // Confirmacao e relatorio ficam logo abaixo da lista de acoes (visiveis sem rolar); "Não será feito" vem depois.
    const status = el("div", "muted");
    pc.appendChild(status);
    const confirmBox = el("div");
    const resultBox = el("div");
    body.appendChild(confirmBox);
    body.appendChild(resultBox);

    const sc = card("Não será feito aqui");
    plan.skipped.forEach((s) => sc.appendChild(el("div", "muted", "• " + s.label + ": " + s.reason)));
    body.appendChild(sc);

    function reveal(node) {
      try { if (node && typeof node.scrollIntoView === "function") node.scrollIntoView(); } catch (e) { /* opcional */ }
    }

    run.addEventListener("click", () => {
      clear(resultBox);
      clear(confirmBox);
      status.textContent = "";
      const ids = Object.keys(picks).filter((k) => picks[k]);
      if (!ids.length) { resultBox.appendChild(el("div", "warn", "Marque pelo menos uma operação.")); return; }
      const cc = card("Confirmar otimização rápida?");
      plan.actions.filter((a) => ids.indexOf(a.id) !== -1).forEach((a) => {
        cc.appendChild(el("div", null, "• " + a.label));
        if (a.destructive) cc.appendChild(el("div", "warn", "  irreversível: " + a.detail[a.detail.length - 1]));
      });
      const yes = el("button", "", "Confirmar e executar");
      const no = el("button", "", "Cancelar");
      no.addEventListener("click", () => { clear(confirmBox); status.textContent = "Cancelado. Nada foi alterado."; });
      yes.addEventListener("click", () => {
        clear(confirmBox);
        status.textContent = "Executando…";
        safe("executar otimização rápida", async () => {
          const res = await runQuick(plan, ids, deps);
          const rc = card("Relatório");
          res.items.forEach((it) => {
            const s = STATUS[it.status];
            rc.appendChild(el("div", s[0], it.label + ": " + s[1] + " — " + it.detail));
            logger.info("Rápida " + it.id + ": " + it.status);
          });
          plan.skipped.forEach((s) => rc.appendChild(el("div", "muted", s.label + ": não executada — " + s.reason)));
          if (res.needsRestart) rc.appendChild(el("div", null, "Reinicie o Photoshop para que RAM máxima e cache tenham efeito."));
          rc.appendChild(el("div", "muted", "Nenhuma quantidade de RAM liberada é afirmada: o plugin só relata o que foi lido de volta."));
          clear(resultBox);
          resultBox.appendChild(rc);
          status.textContent = "Concluído. Veja o relatório logo abaixo.";
          reveal(rc);
        });
      });
      cc.appendChild(el("div", null, " "));
      cc.appendChild(yes);
      cc.appendChild(no);
      confirmBox.appendChild(cc);
      status.textContent = "Confirme ou cancele no quadro logo abaixo.";
      reveal(cc);
    });
  }));
  return root;
}

module.exports = { render };
