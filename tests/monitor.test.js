"use strict";
const assert = require("assert");
const { INTERVALS, normalizeInterval, computeMemory, trackMinFree } = require("../src/core/monitor.js");
const settings = require("../src/core/settings.js");
let n = 0;
const t = (name, fn) => { try { fn(); console.log("OK   - " + name); } catch (e) { console.log("FALHA - " + name + ": " + e.message); n++; } };
const GB = 1073741824;

t("computeMemory: valores normais", () => {
  const m = computeMemory(8 * GB, 2 * GB);
  assert.strictEqual(m.used, 6 * GB); assert.strictEqual(m.usedPct, 75); assert.strictEqual(m.freePct, 25); assert.strictEqual(m.low, false);
});
t("computeMemory: pouca RAM livre (<15%)", () => assert.strictEqual(computeMemory(8 * GB, 0.9 * GB).low, true));
t("computeMemory: invalido => null (nada inventado)", () => {
  [[null, 1], [8, null], [0, 0], [8, 9], [8, -1], [NaN, 1], ["8", 1]].forEach((a) => assert.strictEqual(computeMemory(a[0], a[1]), null));
});
t("trackMinFree", () => {
  assert.strictEqual(trackMinFree(null, 5), 5);
  assert.strictEqual(trackMinFree(5, 7), 5);
  assert.strictEqual(trackMinFree(5, 3), 3);
  assert.strictEqual(trackMinFree(5, null), 5);
});
t("intervalos: so valores permitidos; minimo 5 s", () => {
  assert.deepStrictEqual(INTERVALS, [0, 5, 10, 30, 60]);
  assert.strictEqual(normalizeInterval(1), 0); assert.strictEqual(normalizeInterval("10"), 0);
  assert.strictEqual(normalizeInterval(30), 30); assert.strictEqual(normalizeInterval(undefined), 0);
});
t("settings: monitorInterval padrao 0, persiste e e preservado", () => {
  assert.strictEqual(settings.defaultState().monitorInterval, 0);
  let s = settings.setMonitorInterval(settings.defaultState(), 10);
  s = settings.addEntry(s, { id: "1", changes: [] });
  s = settings.setTempToken(s, "tok");
  assert.strictEqual(s.monitorInterval, 10);
  const r = settings.normalize(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(r.monitorInterval, 10); assert.strictEqual(r.tempToken, "tok");
  assert.strictEqual(settings.normalize({ monitorInterval: 2 }).monitorInterval, 0);
});
if (n) { console.log(n + " falha(s)."); process.exit(1); }
console.log("Todos os testes passaram.");
