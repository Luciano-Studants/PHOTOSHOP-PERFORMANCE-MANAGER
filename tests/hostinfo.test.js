"use strict";
const assert = require("assert");
const { parseReport, diskWarnings } = require("../src/core/hostinfo.js");
const scripts = require("../src/core/helper-scripts.js");
const GB = 1073741824;
let n = 0;
const t = (name, fn) => { try { fn(); console.log("OK   - " + name); } catch (e) { console.log("FALHA - " + name + ": " + e.message); n++; } };
const now = Date.parse("2026-12-16T23:00:00Z");
const good = () => ({
  schema: 1, collectedAt: "2026-12-16T22:59:30.0000000Z", errors: [],
  gpus: [{ name: "NVIDIA GT 710", driverVersion: "1.2", adapterRamBytes: 2147479552 }],
  disks: [{ drive: "C:", sizeBytes: 500 * GB, freeBytes: 120 * GB }, { drive: "D:", sizeBytes: 100 * GB, freeBytes: 5 * GB }],
  cpu: { loadPercent: 37 }, photoshop: { running: true, workingSetBytes: 3 * GB, privateBytes: 3.5 * GB }
});

t("relatorio valido e normalizado", () => {
  const r = parseReport(JSON.stringify(good()), now);
  assert.ok(r.ok); assert.strictEqual(r.report.ageSec, 30); assert.strictEqual(r.report.stale, false);
  assert.strictEqual(r.report.disks[0].freePct, 24); assert.strictEqual(r.report.cpuLoad, 37);
  assert.strictEqual(r.report.photoshop.workingSetBytes, 3 * GB);
});
t("BOM do PowerShell 5.1 e tolerado", () => assert.ok(parseReport("\ufeff" + JSON.stringify(good()), now).ok));
t("relatorio antigo => stale", () => assert.ok(parseReport(JSON.stringify(Object.assign(good(), { collectedAt: "2026-12-16T20:00:00Z" })), now).report.stale));
t("objetos unicos (ConvertTo-Json achata) viram lista", () => {
  const g = good(); g.gpus = g.gpus[0]; g.disks = g.disks[0];
  const r = parseReport(JSON.stringify(g), now).report;
  assert.strictEqual(r.gpus.length, 1); assert.strictEqual(r.disks.length, 1);
});
t("invalidos: nada inventado", () => {
  assert.ok(!parseReport("", now).ok); assert.ok(!parseReport("{x", now).ok);
  assert.ok(!parseReport(JSON.stringify({ schema: 2 }), now).ok);
  assert.ok(!parseReport(JSON.stringify({ schema: 1, collectedAt: "ontem" }), now).ok);
  const g = good(); g.cpu.loadPercent = 400; g.disks[0].freeBytes = 999 * GB; g.gpus[0].adapterRamBytes = -5; g.photoshop.workingSetBytes = "3";
  const r = parseReport(JSON.stringify(g), now).report;
  assert.strictEqual(r.cpuLoad, null); assert.strictEqual(r.disks.length, 1); assert.strictEqual(r.gpus[0].adapterRamBytes, null); assert.strictEqual(r.photoshop.workingSetBytes, null);
});
t("aviso de disco: <10 GB ou <10%", () => {
  const r = parseReport(JSON.stringify(good()), now).report;
  const w = diskWarnings(r.disks);
  assert.strictEqual(w.length, 1); assert.ok(/D:/.test(w[0]));
});
t("scripts: so cmdlets de leitura permitidos, sem rede/exclusao/execucao arbitraria", () => {
  const all = scripts.PS1_TEXT + scripts.BAT_TEXT;
  ["Invoke-WebRequest", "Invoke-RestMethod", "Invoke-Expression", "iex ", "Remove-Item", "Start-Process", "Set-ItemProperty", "New-Item", "curl", "wget", "http:", "https:", "DownloadString", "del ", "rd ", "format ", "reg "].forEach((bad) => {
    assert.ok(all.toLowerCase().indexOf(bad.toLowerCase()) === -1, "contem proibido: " + bad);
  });
  const cmdlets = (scripts.PS1_TEXT.match(/\b[A-Z][a-z]+-[A-Z][A-Za-z]+\b/g) || []).filter((v, i, a) => a.indexOf(v) === i).sort();
  const allowed = ["Get-CimInstance", "Get-Date", "Get-Process", "Join-Path", "Measure-Object", "ForEach-Object", "Set-Content", "Move-Item", "ConvertTo-Json"];
  cmdlets.forEach((c) => assert.ok(allowed.indexOf(c) !== -1, "cmdlet nao previsto: " + c));
});
t("bat: so chama o ps1 irmao, sem caminho embutido", () => {
  assert.ok(/-File "%~dp0ppm-coletar\.ps1"/.test(scripts.BAT_TEXT));
  assert.ok(!/[A-Za-z]:\\/.test(scripts.BAT_TEXT + scripts.PS1_TEXT));
  assert.ok(scripts.BAT_TEXT.indexOf("\r\n") !== -1);
});
if (n) { console.log(n + " falha(s)."); process.exit(1); }
console.log("Todos os testes passaram.");
