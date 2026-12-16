"use strict";
const assert = require("assert");
const { classifyTempFile, summarize, deleteTempFiles, purgeMemory } = require("../src/core/cleanup.js");
const settings = require("../src/core/settings.js");
const H = 3600000, now = Date.now();
let n = 0; const t = (name, fn) => Promise.resolve(fn()).then(() => console.log("OK   - " + name)).catch((e) => { console.log("FALHA - " + name + ": " + e.message); n++; });

(async () => {
  await t("nome fora do padrao => null", () => {
    assert.strictEqual(classifyTempFile({ name: "projeto.psd", size: 1, mtimeMs: 0 }, now), null);
    assert.strictEqual(classifyTempFile({ name: "Photoshop Temp123.bak", size: 1, mtimeMs: 0 }, now), null);
  });
  await t("antigo => deletavel; recente => nao; desconhecido => nao", () => {
    assert.ok(classifyTempFile({ name: "Photoshop Temp1", size: 10, mtimeMs: now - 30 * H }, now).deletable);
    assert.ok(!classifyTempFile({ name: "Photoshop Temp2", size: 10, mtimeMs: now - 2 * H }, now).deletable);
    assert.ok(!classifyTempFile({ name: "Photoshop Temp3", size: null, mtimeMs: now - 99 * H }, now).deletable);
    assert.ok(!classifyTempFile({ name: "Photoshop Temp4", size: 5, mtimeMs: null }, now).deletable);
  });
  await t("summarize", () => {
    const s = summarize([classifyTempFile({ name: "Photoshop Temp1", size: 10, mtimeMs: now - 30 * H }, now), classifyTempFile({ name: "Photoshop Temp2", size: 5, mtimeMs: now }, now)]);
    assert.deepStrictEqual(s, { count: 2, totalBytes: 15, deletableCount: 1, deletableBytes: 10 });
  });
  await t("exclusao: ignora recentes, relata falhas, soma liberado", async () => {
    const deleted = [];
    const deps = { fs: { deleteEntry: async (e) => { if (e === "lock") throw new Error("em uso"); deleted.push(e); } } };
    const mk = (name, size, age, entry) => ({ name, size, mtimeMs: now - age * H, entry });
    const r = await deleteTempFiles([mk("Photoshop Temp1", 100, 30, "a"), mk("Photoshop Temp2", 50, 1, "b"), mk("Photoshop Temp3", 70, 40, "lock"), mk("outro.psd", 9, 99, "c")], deps, now);
    assert.deepStrictEqual(deleted, ["a"]);
    assert.strictEqual(r.freedBytes, 100);
    assert.strictEqual(r.okCount, 1);
    assert.ok(r.results[1].skipped && r.results[3].skipped && !r.results[2].ok);
  });
  await t("purgeMemory: sucesso so se a contagem cair; falha do menu e relatada", async () => {
    let c = 12;
    const mk = (effect) => ({ ps: { countHistoryStates: async () => c, purge: async (k) => { if (k === "clipboard") return { ok: false, error: "x" }; if (effect) c = 1; return { ok: true }; } } });
    let o = await purgeMemory(["histories", "clipboard"], mk(true));
    assert.ok(o[0].ok && o[0].before === 12 && o[0].after === 1);
    assert.ok(!o[1].ok && o[1].error === "x");
    c = 12;
    o = await purgeMemory(["histories"], mk(false));
    assert.ok(!o[0].ok && /não diminuíram/.test(o[0].error));
  });
  await t("purgeMemory: ja no minimo (2 -> 2, 1 doc) nao e falha; acima do minimo sem queda e falha", async () => {
    const mk = (c) => ({ ps: { countDocuments: async () => 1, countHistoryStates: async () => c, purge: async () => ({ ok: true }) } });
    let o = await purgeMemory(["histories"], mk(2));
    assert.ok(o[0].ok && /mínimo/.test(o[0].note));
    o = await purgeMemory(["histories"], mk(9));
    assert.ok(!o[0].ok && /não diminuíram/.test(o[0].error));
  });
  await t("settings preserva tempToken em addEntry/replaceEntry/setCustom", () => {
    let s = settings.setTempToken(settings.defaultState(), "tok");
    s = settings.addEntry(s, { id: "1", changes: [] });
    s = settings.replaceEntry(s, { id: "1", changes: [], restored: true });
    const c = settings.setCustom(s, { maxRAMuse: 60, imageCacheLevels: 3, numberOfHistoryStates: 15 });
    assert.ok(c.ok, JSON.stringify(c));
    assert.strictEqual(c.state.tempToken, "tok");
    assert.strictEqual(settings.normalize(JSON.parse(JSON.stringify(c.state))).tempToken, "tok");
    assert.strictEqual(settings.normalize({ tempToken: 5 }).tempToken, null);
  });
  if (n) { console.log(n + " falha(s)."); process.exit(1); }
  console.log("Todos os testes passaram.");
})();
