"use strict";

// Otimizacao rapida (logica pura). Reune so operacoes que ja existem e foram validadas;
// nada e executado sem o usuario autorizar cada uma, e nada destrutivo vem pre-marcado.

const { computeTargets } = require("./profiles.js");
const { buildPlan, applyPlan } = require("./optimizer.js");
const { purgeMemory } = require("./cleanup.js");

const GB = 1073741824;

/** Perfil sugerido: PC com menos de 6 GB => Econômico; caso contrario Equilibrado (nunca Desempenho automatico). */
function recommendedProfile(totalMem) {
  return typeof totalMem === "number" && totalMem < 6 * GB ? "economico" : "equilibrado";
}

const PROFILE_NAMES = { economico: "Econômico", equilibrado: "Equilibrado" };

/**
 * ctx: { prefs, sys, docs, historyCount (n|null), storageOk }
 * Devolve { actions: [...], skipped: [{label, reason}] }.
 * action: { id, label, detail[], destructive, preselected, payload? }
 */
function buildQuickPlan(ctx) {
  const actions = [];
  const skipped = [];

  // 1. Perfil de desempenho (reversivel pela aba Otimizacao)
  const pid = recommendedProfile(ctx.sys && ctx.sys.totalMem);
  if (!ctx.prefs || !ctx.prefs.available) {
    skipped.push({ label: "Aplicar perfil " + PROFILE_NAMES[pid], reason: "as preferências do Photoshop não estão acessíveis." });
  } else if (!ctx.storageOk) {
    skipped.push({ label: "Aplicar perfil " + PROFILE_NAMES[pid], reason: "o armazenamento do plugin está indisponível, então não há como guardar o backup." });
  } else {
    const tgt = computeTargets(pid, { totalMem: ctx.sys && ctx.sys.totalMem, docs: ctx.docs || [] });
    const plan = buildPlan(ctx.prefs, tgt.values);
    if (!plan.hasChanges) {
      skipped.push({ label: "Aplicar perfil " + PROFILE_NAMES[pid], reason: "as preferências já estão nos valores desse perfil." });
    } else if (plan.blocked) {
      skipped.push({ label: "Aplicar perfil " + PROFILE_NAMES[pid], reason: "algum valor atual está ilegível; não dá para guardar o backup." });
    } else {
      actions.push({
        id: "profile",
        label: "Aplicar perfil " + PROFILE_NAMES[pid],
        detail: plan.changes.filter((c) => c.changed).map((c) => c.label + ": " + c.current + (c.unit || "") + " → " + c.target + (c.unit || ""))
          .concat(plan.needsRestart ? ["Parte só vale após reiniciar o Photoshop."] : [])
          .concat(["Reversível: valores anteriores ficam guardados (aba Otimização)."]),
        destructive: false,
        preselected: true,
        payload: { plan, profileId: pid }
      });
    }
  }

  // 2. Historico e area de transferencia (destrutivos)
  const docCount = ctx.docs ? ctx.docs.length : 0;
  if (docCount === 0) {
    skipped.push({ label: "Limpar histórico", reason: "nenhum documento aberto." });
  } else {
    actions.push({
      id: "histories",
      label: "Limpar histórico de edição",
      detail: [
        (typeof ctx.historyCount === "number" ? "Estados guardados agora: " + ctx.historyCount + ". " : "") + "Remove os estados de edição de TODOS os documentos abertos.",
        "Não dá para desfazer depois."
      ],
      destructive: true,
      preselected: false
    });
  }
  actions.push({
    id: "clipboard",
    label: "Limpar área de transferência do Photoshop",
    detail: ["Descarta o que foi copiado no Photoshop (Ctrl+C). Não dá para recuperar."],
    destructive: true,
    preselected: false
  });

  // 3. O que nao entra na otimizacao rapida
  skipped.push({ label: "Arquivos de rascunho (Photoshop Temp)", reason: "exigem escolher a pasta e confirmar arquivo a arquivo: use a aba Limpeza." });
  skipped.push({ label: "Caches do Photoshop", reason: "o UXP não dá acesso a eles." });
  skipped.push({ label: "Liberar RAM do sistema", reason: "a RAM é controlada pelo Windows e pelo Photoshop; o plugin não promete liberá-la." });
  return { actions, skipped };
}

/**
 * Executa SOMENTE as acoes cujos ids foram autorizados. Devolve { items, needsRestart }.
 * items: [{ id, label, status: "ok"|"falhou"|"nao-autorizada", detail }]
 */
async function runQuick(plan, selectedIds, deps) {
  const items = [];
  let needsRestart = false;
  for (let i = 0; i < plan.actions.length; i++) {
    const a = plan.actions[i];
    if (selectedIds.indexOf(a.id) === -1) {
      items.push({ id: a.id, label: a.label, status: "nao-autorizada", detail: "não selecionada por você." });
      continue;
    }
    try {
      if (a.id === "profile") {
        const res = await applyPlan(a.payload.plan, a.payload.profileId, deps);
        if (res.error) {
          items.push({ id: a.id, label: a.label, status: "falhou", detail: res.error });
        } else if (res.nothingToDo) {
          items.push({ id: a.id, label: a.label, status: "ok", detail: "nada a alterar." });
        } else {
          const bad = Object.keys(res.results).filter((k) => !res.results[k].ok);
          const vals = Object.keys(res.results).map((k) => k + "=" + res.results[k].value).join(", ");
          if (bad.length) items.push({ id: a.id, label: a.label, status: "falhou", detail: "falhou em: " + bad.join(", ") + ". Valores lidos agora: " + vals });
          else items.push({ id: a.id, label: a.label, status: "ok", detail: "valores lidos de volta: " + vals + (res.allVerified ? "" : " (alguns diferem do pedido)") });
          if (res.needsRestart) needsRestart = true;
        }
      } else if (a.id === "histories" || a.id === "clipboard") {
        const out = (await purgeMemory([a.id], deps))[0];
        if (out.ok) {
          items.push({ id: a.id, label: a.label, status: "ok", detail: out.note ? out.note : a.id === "histories" && out.before !== null && out.after !== null ? "estados de histórico: " + out.before + " → " + out.after : "executado." });
        } else {
          items.push({ id: a.id, label: a.label, status: "falhou", detail: out.error });
        }
      }
    } catch (e) {
      items.push({ id: a.id, label: a.label, status: "falhou", detail: e && e.message ? e.message : String(e) });
    }
  }
  return { items, needsRestart };
}

module.exports = { recommendedProfile, buildQuickPlan, runQuick };
