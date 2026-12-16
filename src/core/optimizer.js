"use strict";

const { LIMITS, KEYS, validateValues } = require("./profiles.js");
const settingsLib = require("./settings.js");

/**
 * Monta o plano: o que muda, de quanto para quanto. Nao altera nada.
 * current: valores lidos agora; targets: valores desejados.
 */
function buildPlan(current, targets) {
  const changes = KEYS.map((k) => {
    const L = LIMITS[k];
    const cur = typeof current[k] === "number" ? current[k] : null;
    const target = targets[k];
    const changed = cur !== target;
    const blocked = changed && cur === null; // sem valor atual nao ha como restaurar depois
    return {
      key: k, label: L.label, unit: L.unit, restart: L.restart,
      current: cur, target, changed,
      blockedReason: blocked ? "valor atual ilegível; não é possível guardar o backup" : null
    };
  });
  const toApply = changes.filter((c) => c.changed);
  return {
    changes,
    hasChanges: toApply.length > 0,
    blocked: toApply.some((c) => c.blockedReason !== null),
    needsRestart: toApply.some((c) => c.restart === true)
  };
}

function newId() {
  return String(Date.now()) + "-" + Math.floor(Math.random() * 1000);
}

/**
 * Aplica um plano.
 * Ordem de seguranca: (1) valida, (2) grava o registro/backup em disco, (3) so entao altera o Photoshop,
 * (4) confere os valores lidos. Se o backup nao puder ser salvo, NADA e alterado.
 * deps: { prefs: { set(values) }, settings: { load(), save(state) } }
 */
async function applyPlan(plan, profileId, deps) {
  const toApply = plan.changes.filter((c) => c.changed);
  if (toApply.length === 0) return { ok: true, nothingToDo: true, results: {}, needsRestart: false };
  if (plan.blocked) return { ok: false, error: "Há valores atuais ilegíveis; nada foi alterado." };

  const values = {};
  toApply.forEach((c) => { values[c.key] = c.target; });
  const v = validateValues(values);
  if (!v.ok) return { ok: false, error: v.errors.join(" ") };

  let state;
  const entry = {
    id: newId(), time: new Date().toISOString(), profileId, restored: false,
    changes: toApply.map((c) => ({ key: c.key, before: c.current, after: c.target, applied: false }))
  };
  try {
    state = await deps.settings.load();
    await deps.settings.save(settingsLib.addEntry(state, entry));
  } catch (e) {
    return { ok: false, error: "Não foi possível salvar o backup das configurações atuais (" + (e && e.message ? e.message : e) + "). Nada foi alterado." };
  }

  const results = await deps.prefs.set(v.clean);
  entry.changes.forEach((c) => { c.applied = !!(results[c.key] && results[c.key].ok); });
  try {
    const latest = await deps.settings.load();
    await deps.settings.save(settingsLib.replaceEntry(latest, entry));
  } catch (e) {
    /* o registro inicial ja existe; a falha aqui so deixa o status 'applied' desatualizado */
  }

  const allOk = entry.changes.every((c) => results[c.key] && results[c.key].ok);
  const allVerified = entry.changes.every((c) => results[c.key] && results[c.key].verified);
  return {
    ok: allOk, allVerified, results, entry,
    needsRestart: plan.changes.some((c) => c.changed && c.restart === true && results[c.key] && results[c.key].ok)
  };
}

/** Pre-visualizacao da restauracao da ultima aplicacao (nao altera nada). */
async function previewRestore(current, deps) {
  const state = await deps.settings.load();
  const entry = settingsLib.lastActive(state);
  if (!entry) return null;
  const targets = {};
  entry.changes.filter((c) => c.applied).forEach((c) => { targets[c.key] = c.before; });
  const plan = buildPlan(current, targets);
  // buildPlan marca como "mudanca" qualquer chave ausente em targets; mantem so as restauraveis
  plan.changes = plan.changes.filter((c) => targets[c.key] !== undefined);
  plan.hasChanges = plan.changes.some((c) => c.changed);
  plan.blocked = plan.changes.some((c) => c.blockedReason !== null);
  plan.needsRestart = plan.changes.some((c) => c.changed && c.restart === true);
  return { entry, plan };
}

/** Restaura os valores anteriores da ultima aplicacao e marca o registro como restaurado. */
async function restoreLast(current, deps) {
  const pv = await previewRestore(current, deps);
  if (!pv) return { ok: false, error: "Não há aplicação anterior para restaurar." };
  const values = {};
  pv.plan.changes.filter((c) => c.changed).forEach((c) => { values[c.key] = c.target; });
  let results = {};
  if (Object.keys(values).length > 0) {
    const v = validateValues(values);
    if (!v.ok) return { ok: false, error: v.errors.join(" ") };
    results = await deps.prefs.set(v.clean);
  }
  const allOk = Object.keys(values).every((k) => results[k] && results[k].ok);
  if (allOk) {
    try {
      const state = await deps.settings.load();
      const e = state.log.find((x) => x.id === pv.entry.id);
      if (e) {
        e.restored = true;
        await deps.settings.save(settingsLib.replaceEntry(state, e));
      }
    } catch (e) {
      return { ok: true, results, warning: "Valores restaurados, mas o registro não pôde ser atualizado.", needsRestart: pv.plan.needsRestart };
    }
  }
  return { ok: allOk, results, needsRestart: pv.plan.needsRestart };
}

module.exports = { buildPlan, applyPlan, previewRestore, restoreLast };
