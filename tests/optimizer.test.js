"use strict";
// Testes de perfis, plano, aplicacao, backup e restauracao com Photoshop/armazenamento simulados.
const profiles = require("../src/core/profiles.js");
const settingsLib = require("../src/core/settings.js");
const optimizer = require("../src/core/optimizer.js");

let failed = 0;
function check(name, cond) {
  console.log((cond ? "OK   " : "FALHA") + " - " + name);
  if (!cond) failed++;
}
const GB = 1073741824;

// ---------- perfis ----------
const ctx8 = { totalMem: 7.9 * GB, docs: [] };
const ctx16 = { totalMem: 16 * GB, docs: [] };
const eco = profiles.computeTargets("economico", ctx8).values;
const bal = profiles.computeTargets("equilibrado", ctx8).values;
const perf = profiles.computeTargets("desempenho", ctx8).values;
check("economico < equilibrado < desempenho em RAM maxima", eco.maxRAMuse < bal.maxRAMuse && bal.maxRAMuse < perf.maxRAMuse);
check("PC de 8 GB: desempenho no topo da faixa ideal (72%)", perf.maxRAMuse === 72);
check("PC de 16 GB: desempenho 75%", profiles.computeTargets("desempenho", ctx16).values.maxRAMuse === 75);
check("RAM desconhecida => conservador (72%)", profiles.computeTargets("desempenho", { totalMem: null, docs: [] }).values.maxRAMuse === 72);
["economico", "equilibrado", "desempenho"].forEach((id) => {
  [ctx8, ctx16].forEach((c) => check("valores validos: " + id, profiles.validateValues(profiles.computeTargets(id, c).values).ok));
});
check("perfil inexistente => null", profiles.computeTargets("xyz", ctx8) === null);
const manyL = [{ topLevelLayers: 80, megapixels: 5 }];
const bigF = [{ topLevelLayers: 5, megapixels: 60 }];
check("muitas camadas => cache 4", profiles.computeTargets("desempenho", { totalMem: 8 * GB, docs: manyL }).values.imageCacheLevels === 4);
check("doc grande/poucas camadas => cache 6", profiles.computeTargets("desempenho", { totalMem: 8 * GB, docs: bigF }).values.imageCacheLevels === 6);

// ---------- validacao ----------
check("RAM 1% invalido", !profiles.validateValues({ maxRAMuse: 1 }).ok);
check("RAM 100% invalido", !profiles.validateValues({ maxRAMuse: 100 }).ok);
check("cache 9 invalido", !profiles.validateValues({ imageCacheLevels: 9 }).ok);
check("historico 0 invalido", !profiles.validateValues({ numberOfHistoryStates: 0 }).ok);
check("decimal invalido", !profiles.validateValues({ maxRAMuse: 70.5 }).ok);
check("texto invalido", !profiles.validateValues({ maxRAMuse: "70" }).ok);
check("limites validos", profiles.validateValues({ maxRAMuse: 2, imageCacheLevels: 8, numberOfHistoryStates: 1000 }).ok);

// ---------- plano ----------
const current = { maxRAMuse: 80, imageCacheLevels: 5, numberOfHistoryStates: 20 };
let plan = optimizer.buildPlan(current, bal);
check("plano: 2 mudancas (RAM e cache)", plan.changes.filter((c) => c.changed).length === 2 && plan.hasChanges);
check("plano: exige reinicio", plan.needsRestart);
plan = optimizer.buildPlan(current, current);
check("plano igual ao atual => sem mudancas", !plan.hasChanges);
plan = optimizer.buildPlan({ maxRAMuse: null, imageCacheLevels: 5, numberOfHistoryStates: 20 }, bal);
check("valor atual ilegivel => bloqueado", plan.blocked);

// ---------- ambiente simulado ----------
function makeEnv(initialPrefs, opts) {
  opts = opts || {};
  const env = { prefs: Object.assign({}, initialPrefs), file: null, saves: 0, setCalls: 0 };
  env.deps = {
    settings: {
      async load() { return settingsLib.normalize(env.file ? JSON.parse(env.file) : null); },
      async save(s) {
        if (opts.failSave) throw new Error("disco cheio");
        env.saves++;
        env.file = JSON.stringify(s);
      }
    },
    prefs: {
      async set(values) {
        env.setCalls++;
        const res = {};
        Object.keys(values).forEach((k) => {
          if (opts.failKey === k) { res[k] = { ok: false, value: env.prefs[k], verified: false, error: "negado" }; return; }
          env.prefs[k] = values[k];
          res[k] = { ok: true, value: env.prefs[k], verified: true, error: null };
        });
        return res;
      }
    }
  };
  return env;
}

(async () => {
  // aplicar + restaurar
  let env = makeEnv(current);
  plan = optimizer.buildPlan(env.prefs, bal);
  let res = await optimizer.applyPlan(plan, "equilibrado", env.deps);
  check("aplicar: ok e valores gravados", res.ok && env.prefs.maxRAMuse === 65 && env.prefs.imageCacheLevels === 4);
  check("aplicar: historico (sem mudanca) nao foi tocado", env.prefs.numberOfHistoryStates === 20);
  check("aplicar: reinicio necessario", res.needsRestart === true);
  let state = await env.deps.settings.load();
  check("registro guardou valores anteriores", state.log.length === 1 && state.log[0].changes.find((c) => c.key === "maxRAMuse").before === 80);
  check("registro marca aplicado", state.log[0].changes.every((c) => c.applied));
  res = await optimizer.restoreLast(env.prefs, env.deps);
  check("restaurar: valores originais voltam", res.ok && env.prefs.maxRAMuse === 80 && env.prefs.imageCacheLevels === 5);
  state = await env.deps.settings.load();
  check("registro marcado como restaurado", state.log[0].restored === true && settingsLib.lastActive(state) === null);
  res = await optimizer.restoreLast(env.prefs, env.deps);
  check("restaurar de novo => nada a restaurar", !res.ok);

  // backup falha => nada alterado
  env = makeEnv(current, { failSave: true });
  plan = optimizer.buildPlan(env.prefs, eco);
  res = await optimizer.applyPlan(plan, "economico", env.deps);
  check("backup falhou => nao aplica", !res.ok && env.setCalls === 0 && env.prefs.maxRAMuse === 80 && /Nada foi alterado/.test(res.error));

  // falha parcial
  env = makeEnv(current, { failKey: "imageCacheLevels" });
  plan = optimizer.buildPlan(env.prefs, bal);
  res = await optimizer.applyPlan(plan, "equilibrado", env.deps);
  state = await env.deps.settings.load();
  check("falha parcial: ok=false", res.ok === false);
  check("falha parcial: registro marca so o que aplicou", state.log[0].changes.find((c) => c.key === "maxRAMuse").applied === true && state.log[0].changes.find((c) => c.key === "imageCacheLevels").applied === false);
  res = await optimizer.restoreLast(env.prefs, env.deps);
  check("restaurar apos falha parcial devolve so o aplicado", res.ok && env.prefs.maxRAMuse === 80 && env.prefs.imageCacheLevels === 5);

  // nada a fazer
  env = makeEnv(bal);
  plan = optimizer.buildPlan(env.prefs, bal);
  res = await optimizer.applyPlan(plan, "equilibrado", env.deps);
  check("sem mudancas: nao grava nem altera", res.ok && res.nothingToDo && env.saves === 0 && env.setCalls === 0);

  // valor invalido nunca chega ao Photoshop
  env = makeEnv(current);
  plan = optimizer.buildPlan(env.prefs, { maxRAMuse: 150, imageCacheLevels: 5, numberOfHistoryStates: 20 });
  res = await optimizer.applyPlan(plan, "personalizado", env.deps);
  check("valor fora da faixa e recusado", !res.ok && env.setCalls === 0);

  // ---------- settings ----------
  check("normalize: lixo => estado padrao", JSON.stringify(settingsLib.normalize("abc")) === JSON.stringify(settingsLib.defaultState()));
  check("normalize: custom invalido descartado", settingsLib.normalize({ custom: { maxRAMuse: 500, imageCacheLevels: 4, numberOfHistoryStates: 20 }, log: [] }).custom === null);
  let st = settingsLib.defaultState();
  for (let i = 0; i < 30; i++) st = settingsLib.addEntry(st, { id: "e" + i, changes: [], restored: false });
  check("registro limitado a " + settingsLib.MAX_LOG, st.log.length === settingsLib.MAX_LOG && st.log[st.log.length - 1].id === "e29");
  check("setCustom exige todos os campos", !settingsLib.setCustom(settingsLib.defaultState(), { maxRAMuse: 70 }).ok);
  const okc = settingsLib.setCustom(settingsLib.defaultState(), { maxRAMuse: 70, imageCacheLevels: 4, numberOfHistoryStates: 20 });
  check("setCustom valido salva", okc.ok && okc.state.custom.maxRAMuse === 70);
  check("setCustom invalido recusado", !settingsLib.setCustom(settingsLib.defaultState(), { maxRAMuse: 0, imageCacheLevels: 4, numberOfHistoryStates: 20 }).ok);

  console.log(failed === 0 ? "\nTodos os testes passaram." : "\n" + failed + " teste(s) falharam.");
  process.exit(failed === 0 ? 0 : 1);
})();
