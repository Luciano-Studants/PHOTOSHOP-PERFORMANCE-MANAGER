"use strict";
// Verificacoes estaticas e unitarias (rodar com: node tests/check.js).
// NAO substitui o teste no Photoshop real (criterio de aceitacao 2).

const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
let failed = 0;
function check(name, cond) {
  console.log((cond ? "OK   " : "FALHA") + " - " + name);
  if (!cond) failed++;
}

// 1. manifest
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
check("manifest v5", manifest.manifestVersion === 5);
check("host PS minVersion 24.0.0", manifest.host.app === "PS" && manifest.host.minVersion === "24.0.0");
check("painel declarado", manifest.entrypoints.some((e) => e.type === "panel" && e.id === "ppmPanel"));
check("permissoes minimas: pasta escolhida pelo usuario + abrir apenas .bat", JSON.stringify(manifest.requiredPermissions) === JSON.stringify({ localFileSystem: "request", launchProcess: { schemes: [], extensions: [".bat"] } }));
check("main existe", fs.existsSync(path.join(root, manifest.main)));

// 2. versoes
const { parseVersion, isVersionAtLeast } = require("../src/utils/validation");
check("parse 24.7.1", JSON.stringify(parseVersion("24.7.1")) === '{"major":24,"minor":7,"patch":1}');
check("24.7.1 >= 24.0.0", isVersionAtLeast("24.7.1", "24.0.0"));
check("23.5.0 < 24.0.0", !isVersionAtLeast("23.5.0", "24.0.0"));
check("versao invalida => false", !isVersionAtLeast("abc", "24.0.0") && !isVersionAtLeast(undefined, "24.0.0"));

// 3. logger com limite
const logger = require("../src/utils/logger");
for (let i = 0; i < 250; i++) logger.info("x" + i);
check("logger limitado a " + logger.MAX_ENTRIES, logger.getEntries().length === logger.MAX_ENTRIES);

// 4. todos os require relativos resolvem para arquivos existentes
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]);
}
let broken = [];
walk(path.join(root, "src")).filter((f) => f.endsWith(".js")).forEach((f) => {
  const src = fs.readFileSync(f, "utf8");
  const re = /require\("(\.[^"]+)"\)/g;
  let m;
  while ((m = re.exec(src))) {
    const target = path.resolve(path.dirname(f), m[1]);
    if (!fs.existsSync(target + ".js") && !fs.existsSync(target)) broken.push(f + " -> " + m[1]);
  }
});
check("requires relativos resolvem" + (broken.length ? " (" + broken.join(", ") + ")" : ""), broken.length === 0);

// 5. html referencia arquivos existentes
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
["boot.js", "src/main.js", "src/styles/main.css"].forEach((p) =>
  check("index.html referencia/arquivo existe: " + p, fs.existsSync(path.join(root, p))));
check("index.html carrega boot.js", html.includes('src="boot.js"'));

console.log(failed === 0 ? "\nTodas as verificacoes passaram." : "\n" + failed + " verificacao(oes) falharam.");
process.exit(failed === 0 ? 0 : 1);
