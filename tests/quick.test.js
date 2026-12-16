"use strict";
const assert = require("assert");
const { recommendedProfile, buildQuickPlan, runQuick } = require("../src/core/quick.js");
const GB = 1073741824;
let n = 0;
const t = (name, fn) => Promise.resolve().then(fn).then(() => console.log("OK   - " + name)).catch((e) => { console.log("FALHA - " + name + ": " + e.message); n++; });
const ctx = (o) => Object.assign({ prefs: { available: true, maxRAMuse: 80, imageCacheLevels: 5, numberOfHistoryStates: 20 }, sys: { totalMem: 7.9 * GB }, docs: [{ name: "a" }], historyCount: 8, storageOk: true }, o || {});

(async () => {
  await t("perfil recomendado", () => { assert.strictEqual(recommendedProfile(4 * GB), "economico"); assert.strictEqual(recommendedProfile(7.9 * GB), "equilibrado"); assert.strictEqual(recommendedProfile(null), "equilibrado"); });
  await t("plano: so o perfil vem marcado; destrutivos nao", () => {
    const p = buildQuickPlan(ctx());
    const by = (id) => p.actions.find((a) => a.id === id);
    assert.ok(by("profile").preselected && !by("profile").destructive);
    assert.ok(by("histories").destructive && !by("histories").preselected);
    assert.ok(by("clipboard").destructive && !by("clipboard").preselected);
    assert.ok(p.skipped.some((s) => /rascunho/i.test(s.label)));
  });
  await t("sem documentos: sem limpar historico; prefs ja no perfil: pula", () => {
    let p = buildQuickPlan(ctx({ docs: [] }));
    assert.ok(!p.actions.some((a) => a.id === "histories") && p.skipped.some((s) => /histórico/.test(s.label)));
    p = buildQuickPlan(ctx({ prefs: { available: true, maxRAMuse: 65, imageCacheLevels: 4, numberOfHistoryStates: 20 } }));
    assert.ok(!p.actions.some((a) => a.id === "profile"));
    p = buildQuickPlan(ctx({ storageOk: false }));
    assert.ok(!p.actions.some((a) => a.id === "profile") && p.skipped.some((s) => /backup/.test(s.reason)));
    p = buildQuickPlan(ctx({ prefs: { available: false } }));
    assert.ok(!p.actions.some((a) => a.id === "profile"));
  });
  await t("execucao: so autorizadas; falha de uma nao impede as outras; relatorio completo", async () => {
    let saved = null;
    const calls = [];
    const deps = {
      settings: { load: async () => saved || { schema: 1, custom: null, log: [] }, save: async (s) => { saved = s; } },
      prefs: { set: async (v) => { calls.push("prefs"); const r = {}; Object.keys(v).forEach((k) => { r[k] = { ok: true, value: v[k], verified: true }; }); return r; } },
      ps: { countHistoryStates: async () => 8, purge: async (k) => { calls.push(k); return k === "clipboard" ? { ok: false, error: "item desativado" } : { ok: true }; } }
    };
    const p = buildQuickPlan(ctx());
    const r = await runQuick(p, ["profile", "clipboard"], deps);
    const st = (id) => r.items.find((i) => i.id === id).status;
    assert.strictEqual(st("profile"), "ok");
    assert.strictEqual(st("clipboard"), "falhou");
    assert.strictEqual(st("histories"), "nao-autorizada");
    assert.ok(!calls.includes("histories"));
    assert.ok(r.needsRestart);
  });
  await t("execucao: backup falha => perfil nao aplicado", async () => {
    const deps = { settings: { load: async () => { throw new Error("sem disco"); }, save: async () => {} }, prefs: { set: async () => { throw new Error("nao deveria"); } }, ps: {} };
    const r = await runQuick(buildQuickPlan(ctx()), ["profile"], deps);
    assert.strictEqual(r.items.find((i) => i.id === "profile").status, "falhou");
  });
  if (n) { console.log(n + " falha(s)."); process.exit(1); }
  console.log("Todos os testes passaram.");
})();
