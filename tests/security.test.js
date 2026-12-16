"use strict";
// Auditoria estatica (Fase 9): procura no codigo-fonte padroes proibidos pelo projeto.
const fs = require("fs");
const path = require("path");
const assert = require("assert");
let n = 0;
const t = (name, fn) => { try { fn(); console.log("OK   - " + name); } catch (e) { console.log("FALHA - " + name + ": " + e.message); n++; } };

function list(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? list(path.join(dir, d.name)) : [path.join(dir, d.name)]);
}
const root = path.join(__dirname, "..");
const files = list(path.join(root, "src")).filter((f) => f.endsWith(".js")).concat([path.join(root, "boot.js")]);
const src = {};
files.forEach((f) => { src[path.relative(root, f).replace(/\\/g, "/")] = fs.readFileSync(f, "utf8"); });
const names = Object.keys(src);

t("sem eval / new Function / strings como codigo", () => {
  names.forEach((f) => { assert.ok(!/\beval\s*\(|new Function\s*\(|setTimeout\s*\(\s*["'`]/.test(src[f]), f); });
});
t("sem rede (fetch, XMLHttpRequest, WebSocket, http)", () => {
  names.forEach((f) => { assert.ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|require\(["'](https?|net|dgram)["']\)/.test(src[f]), f); });
});
t("sem child_process / execucao de comandos", () => {
  names.forEach((f) => { assert.ok(!/child_process|\.exec\(|\.spawn\(|execSync/.test(src[f]), f); });
});
t("exclusao de arquivos (.delete) so em fs-service e helper-service", () => {
  names.forEach((f) => {
    if (/\.delete\(\)/.test(src[f])) assert.ok(/services\/(fs|helper)-service\.js$/.test(f), f + " apaga arquivo fora dos servicos previstos");
  });
});
t("fs-service: exclusao so e chamada por cleanup.js (que reclassifica antes) ", () => {
  const callers = names.filter((f) => /deleteEntry\(/.test(src[f]) && !/services\/fs-service\.js$/.test(f));
  assert.deepStrictEqual(callers, ["src/core/cleanup.js"]);
  assert.ok(/classifyTempFile/.test(src["src/core/cleanup.js"]));
});
t("helper-service: so remove o proprio sistema.json", () => {
  const s = src["src/services/helper-service.js"];
  const dels = s.match(/\.delete\(\)/g) || [];
  assert.strictEqual(dels.length, 1);
  assert.ok(/old\.delete\(\)/.test(s) && /REPORT_NAME/.test(s));
});
t("timers (setInterval) existem so no monitor, com clearInterval", () => {
  names.forEach((f) => {
    if (/setInterval\(/.test(src[f])) assert.ok(/monitor-panel\.js$/.test(f) && /clearInterval\(/.test(src[f]), f);
  });
});
t("nenhum innerHTML / document.write (sem injecao de HTML)", () => {
  names.forEach((f) => { assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(src[f]), f); });
});
t("sem dependencias externas (package.json)", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  assert.ok(!pkg.dependencies || Object.keys(pkg.dependencies).length === 0);
});
t("todo require de modulo de terceiros e so uxp / photoshop / os", () => {
  names.forEach((f) => {
    (src[f].match(/require\(["']([^."'][^"']*)["']\)/g) || []).forEach((m) => {
      const mod = m.replace(/require\(["']|["']\)/g, "");
      assert.ok(["uxp", "photoshop", "os"].indexOf(mod) !== -1, f + " usa modulo inesperado: " + mod);
    });
  });
});
if (n) { console.log(n + " falha(s)."); process.exit(1); }
console.log("Todos os testes passaram.");
