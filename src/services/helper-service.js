"use strict";

// Integracao com o componente auxiliar do Windows: gera os scripts na pasta de dados do plugin, executa o .bat
// (consentimento do usuario exigido pelo UXP) e le o sistema.json resultante.

const scripts = require("../core/helper-scripts.js");
const { parseReport } = require("../core/hostinfo.js");

function uxp() { return require("uxp"); }

async function dataFolder() {
  return uxp().storage.localFileSystem.getDataFolder();
}

async function entryOrNull(folder, name) {
  try {
    return await folder.getEntry(name);
  } catch (e) {
    return null;
  }
}

async function writeIfDifferent(folder, name, text) {
  const cur = await entryOrNull(folder, name);
  if (cur) {
    try {
      if ((await cur.read()) === text) return cur;
    } catch (e) { /* reescreve */ }
  }
  const f = cur || (await folder.createFile(name, { overwrite: true }));
  await f.write(text);
  return f;
}

/** Garante que os dois scripts existem com o conteudo exato esperado. Devolve { folder, bat, ps1 }. */
async function installScripts() {
  const folder = await dataFolder();
  const ps1 = await writeIfDifferent(folder, scripts.PS1_NAME, scripts.PS1_TEXT);
  const bat = await writeIfDifferent(folder, scripts.BAT_NAME, scripts.BAT_TEXT);
  return { folder, bat, ps1 };
}

/** Le o ultimo relatorio salvo, se existir. */
async function readLastReport() {
  const folder = await dataFolder();
  const f = await entryOrNull(folder, scripts.REPORT_NAME);
  if (!f) return { ok: false, missing: true, error: "nenhum relatório coletado ainda." };
  return parseReport(await f.read(), Date.now());
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Executa o coletor e espera o relatorio novo (ate timeoutMs). O relatorio antigo e removido antes,
 * para nunca confundir dado velho com dado novo. Devolve { ok, report|error, scriptsPath }.
 */
async function collect(timeoutMs) {
  const { folder, bat } = await installScripts();
  const old = await entryOrNull(folder, scripts.REPORT_NAME);
  if (old) {
    try { await old.delete(); } catch (e) { return { ok: false, error: "não foi possível remover o relatório anterior: " + (e && e.message ? e.message : e) }; }
  }
  const startMs = Date.now();
  const msg = await uxp().shell.openPath(bat.nativePath);
  if (typeof msg === "string" && msg.length) return { ok: false, error: "o Windows/UXP recusou executar o coletor: " + msg, scriptsPath: folder.nativePath };
  const limit = typeof timeoutMs === "number" ? timeoutMs : 20000;
  while (Date.now() - startMs < limit) {
    await sleep(1000);
    const f = await entryOrNull(folder, scripts.REPORT_NAME);
    if (f) {
      let text = null;
      try { text = await f.read(); } catch (e) { /* ainda sendo gravado */ }
      if (text) {
        const res = parseReport(text, Date.now());
        if (res.ok) return Object.assign({ scriptsPath: folder.nativePath }, res);
      }
    }
  }
  return { ok: false, error: "o coletor não gerou o relatório em " + Math.round(limit / 1000) + " s (confirme a janela de permissão e tente de novo).", scriptsPath: folder.nativePath };
}

module.exports = { installScripts, readLastReport, collect };
