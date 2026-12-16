"use strict";

const { el, card, row } = require("./ui.js");
const { safe } = require("../utils/error-handler.js");
const { PROFILES, computeTargets } = require("../core/profiles.js");
const { buildPlan, applyPlan, previewRestore, restoreLast } = require("../core/optimizer.js");
const { deps, settings } = require("../core/runtime.js");
const { getPerformancePreferences, getOpenDocuments } = require("../services/photoshop-service.js");
const { getSystemInfo } = require("../services/system-service.js");
const { analyzeDocument } = require("../core/diagnostics.js");
const { formatTime, profileName } = require("../utils/format.js");
const logger = require("../utils/logger.js");

let selected = null; // perfil escolhido (persiste ao trocar de aba)

function fmt(v, unit) {
  return v === null || v === undefined ? "indisponível" : String(v) + (unit || "");
}

function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

async function loadContext() {
  const prefs = getPerformancePreferences();
  const sys = getSystemInfo();
  const docs = getOpenDocuments().documents.map(analyzeDocument);
  let state = null;
  let storageError = null;
  try {
    state = await settings.load();
  } catch (e) {
    storageError = e && e.message ? e.message : String(e);
  }
  return { prefs, sys, docs, state, storageError };
}

function drawPlanRows(container, plan, reasons) {
  plan.changes.forEach((c) => {
    const text = c.changed ? fmt(c.current, c.unit) + "  →  " + fmt(c.target, c.unit) : fmt(c.current, c.unit) + " (sem mudança)";
    container.appendChild(row(c.label, text, c.changed ? "warn" : "muted"));
    if (c.changed && reasons && reasons[c.key]) container.appendChild(el("div", "muted", reasons[c.key]));
    if (c.changed && c.restart === true) container.appendChild(el("div", "muted", "Só vale após reiniciar o Photoshop."));
    if (c.changed && c.restart === null) container.appendChild(el("div", "muted", "Pode exigir reiniciar o Photoshop (não confirmado)."));
    if (c.blockedReason) container.appendChild(el("div", "warn", "Bloqueado: " + c.blockedReason + "."));
  });
}

function drawResult(box, res) {
  clear(box);
  const c = card(res.ok ? "Resultado" : "Resultado (com problemas)");
  if (res.error) {
    c.appendChild(el("div", "warn", res.error));
  } else if (res.nothingToDo) {
    c.appendChild(el("div", null, "Nada a alterar: os valores já são os do perfil."));
  } else {
    const changes = (res.entry && res.entry.changes) || [];
    changes.forEach((ch) => {
      const r = res.results[ch.key];
      if (r && r.ok) {
        c.appendChild(el("div", r.verified ? "ok" : "warn",
          ch.key + ": aplicado (valor lido agora: " + fmt(r.value) + ")" + (r.verified ? "" : " — difere do valor pedido")));
      } else {
        c.appendChild(el("div", "warn", ch.key + ": falhou — " + (r && r.error ? r.error : "erro desconhecido")));
      }
    });
    if (res.needsRestart) c.appendChild(el("div", null, "Reinicie o Photoshop para que RAM máxima e cache tenham efeito."));
    if (res.warning) c.appendChild(el("div", "warn", res.warning));
    c.appendChild(el("div", "muted", "Os valores anteriores foram guardados e podem ser restaurados abaixo."));
  }
  box.appendChild(c);
}

function render() {
  const root = el("div");
  root.appendChild(el("h2", null, "Otimização"));
  root.appendChild(el("div", "muted", "Escolha um perfil para ver o que será alterado. Nada é aplicado sem a sua confirmação."));
  root.appendChild(el("div", null, " "));

  const bar = el("div", "nav");
  const detail = el("div");
  const confirmBox = el("div");
  const resultBox = el("div");
  const undoBox = el("div");
  [bar, detail, confirmBox, resultBox, undoBox].forEach((n) => root.appendChild(n));

  const profileButtons = {};
  PROFILES.concat([{ id: "personalizado", name: "Personalizado" }]).forEach((p) => {
    const b = el("button", selected === p.id ? "active" : "", p.name);
    b.addEventListener("click", () => {
      selected = p.id;
      clear(confirmBox);
      clear(resultBox);
      Object.keys(profileButtons).forEach((k) => { profileButtons[k].className = k === selected ? "active" : ""; });
      refresh();
    });
    profileButtons[p.id] = b;
    bar.appendChild(b);
  });

  function askConfirm(title, planLines, onYes) {
    clear(confirmBox);
    const c = card(title);
    planLines.forEach((t) => c.appendChild(el("div", null, t)));
    const yes = el("button", "", "Confirmar e aplicar");
    const no = el("button", "", "Cancelar");
    yes.addEventListener("click", () => { clear(confirmBox); safe("aplicar", onYes); });
    no.addEventListener("click", () => clear(confirmBox));
    c.appendChild(el("div", null, " "));
    c.appendChild(yes);
    c.appendChild(no);
    confirmBox.appendChild(c);
  }

  async function refresh() {
    await safe("atualizar painel de otimização", async () => {
      const ctx = await loadContext();
      clear(detail);
      clear(undoBox);

      if (!ctx.prefs.available) {
        detail.appendChild(el("div", "warn", "As preferências do Photoshop não estão acessíveis."));
        return;
      }
      if (ctx.storageError) {
        detail.appendChild(el("div", "warn", "Armazenamento do plugin indisponível (" + ctx.storageError + "). Sem backup, a aplicação fica bloqueada."));
      }

      if (selected) {
        let tgt = null;
        let desc = "";
        if (selected === "personalizado") {
          tgt = ctx.state && ctx.state.custom ? { values: ctx.state.custom, reasons: {} } : null;
          desc = "Valores definidos por você na aba Config.";
          if (!tgt) detail.appendChild(el("div", "warn", "Nenhum perfil personalizado salvo. Defina os valores na aba Config."));
        } else {
          tgt = computeTargets(selected, { totalMem: ctx.sys.totalMem, docs: ctx.docs });
          const p = PROFILES.find((x) => x.id === selected);
          desc = p ? p.desc : "";
        }
        if (tgt) {
          const plan = buildPlan(ctx.prefs, tgt.values);
          const pc = card("Plano: " + profileName(selected));
          pc.appendChild(el("div", "muted", desc));
          pc.appendChild(el("div", "muted", "A RAM máxima é um percentual da \"RAM Disponível\" mostrada em Preferências > Desempenho, não da RAM total."));
          pc.appendChild(el("div", null, " "));
          drawPlanRows(pc, plan, tgt.reasons);
          const apply = el("button", "", "Aplicar perfil");
          if (!plan.hasChanges || plan.blocked || ctx.storageError) apply.setAttribute("disabled", "disabled");
          apply.addEventListener("click", () => {
            const lines = plan.changes.filter((c) => c.changed).map((c) => c.label + ": " + fmt(c.current, c.unit) + " → " + fmt(c.target, c.unit));
            if (plan.needsRestart) lines.push("Será necessário reiniciar o Photoshop para parte das mudanças valer.");
            lines.push("Os valores atuais serão guardados para restauração.");
            askConfirm("Aplicar perfil " + profileName(selected) + "?", lines, async () => {
              const res = await applyPlan(plan, selected, deps);
              logger.info("Perfil " + selected + " aplicado: " + (res.ok ? "ok" : (res.error || "com falhas")));
              drawResult(resultBox, res);
              await refresh();
            });
          });
          pc.appendChild(el("div", null, " "));
          pc.appendChild(apply);
          detail.appendChild(pc);
        }
      } else {
        detail.appendChild(el("div", "muted", "Nenhum perfil selecionado."));
      }

      // Restauracao da ultima aplicacao
      const pv = ctx.state ? await previewRestore(ctx.prefs, deps) : null;
      if (pv && pv.entry) {
        const uc = card("Restaurar configurações anteriores");
        uc.appendChild(el("div", "muted", "Última aplicação: " + formatTime(pv.entry.time) + " (perfil " + profileName(pv.entry.profileId) + ")."));
        drawPlanRows(uc, pv.plan, null);
        const undo = el("button", "", "Restaurar valores anteriores");
        if (!pv.plan.hasChanges) undo.setAttribute("disabled", "disabled");
        undo.addEventListener("click", () => {
          const lines = pv.plan.changes.filter((c) => c.changed).map((c) => c.label + ": " + fmt(c.current, c.unit) + " → " + fmt(c.target, c.unit));
          askConfirm("Restaurar valores anteriores?", lines, async () => {
            const res = await restoreLast(ctx.prefs, deps);
            logger.info("Restauração: " + (res.ok ? "ok" : (res.error || "com falhas")));
            drawResult(resultBox, res.ok ? { ok: true, results: res.results, entry: { changes: Object.keys(res.results).map((k) => ({ key: k })) }, needsRestart: res.needsRestart, warning: res.warning } : { ok: false, error: res.error || "A restauração falhou em alguns valores." });
            await refresh();
          });
        });
        uc.appendChild(el("div", null, " "));
        uc.appendChild(undo);
        undoBox.appendChild(uc);
      }
    });
  }

  refresh();
  return root;
}

module.exports = { render };
