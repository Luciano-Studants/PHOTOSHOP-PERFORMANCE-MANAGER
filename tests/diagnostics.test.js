"use strict";
// Testes das regras puras de diagnostico (fora do Photoshop). Rodar: node tests/diagnostics.test.js
const { parseBits, parseChannels, analyzeDocument, buildRecommendations, runDiagnostics } = require("../src/core/diagnostics.js");
const { formatBytes } = require("../src/utils/format.js");

let failed = 0;
function check(name, cond) {
  console.log((cond ? "OK   " : "FALHA") + " - " + name);
  if (!cond) failed++;
}
const GB = 1073741824;

// parse de bits / canais
check("bits 8", parseBits("8") === 8 && parseBits("bitDepth8") === 8 && parseBits("EIGHT") === 8);
check("bits 16", parseBits("16") === 16 && parseBits("bitDepth16") === 16);
check("bits 32", parseBits("32") === 32 && parseBits("THIRTYTWO") === 32);
check("bits desconhecido => null", parseBits("xyz") === null && parseBits(null) === null);
check("canais RGB/CMYK/Gray", parseChannels("RGBColor") === 3 && parseChannels("CMYK") === 4 && parseChannels("grayscale") === 1);
check("canais desconhecido => null", parseChannels("multichannel") === null);

// analise de documento
const d = analyzeDocument({ name: "a", width: 1000, height: 2000, modeRaw: "RGB", bitsRaw: "8", topLevelLayers: 3 });
check("megapixels 2.0", Math.abs(d.megapixels - 2) < 1e-9);
check("estimativa 1000x2000x3x1 = 6.000.000 bytes", d.estimatedLayerBytes === 6000000);
const d16 = analyzeDocument({ name: "b", width: 1000, height: 2000, modeRaw: "RGB", bitsRaw: "16" });
check("16 bits dobra a estimativa", d16.estimatedLayerBytes === 12000000);
const unk = analyzeDocument({ name: "c", width: 10, height: 10, modeRaw: "???", bitsRaw: "???" });
check("modo desconhecido => sem estimativa (nao inventa)", unk.estimatedLayerBytes === null);
const nodata = analyzeDocument({ name: "d", width: null, height: null });
check("sem dimensoes => megapixels null", nodata.megapixels === null);

// regras
const has = (recs, re) => recs.some((r) => re.test(r.text));
let r = buildRecommendations({ system: { totalMem: 4 * GB, freeMem: 2 * GB }, prefs: {}, docs: [] });
check("RAM 4 GB gera aviso", has(r, /RAM total baixa/));
r = buildRecommendations({ system: { totalMem: 7.9 * GB, freeMem: 4 * GB }, prefs: {}, docs: [] });
check("RAM 7,9 GB (PC de 8 GB) => 'limitada', nao 'baixa'", has(r, /RAM limitada/) && !has(r, /RAM total baixa/));
r = buildRecommendations({ system: { totalMem: 16 * GB, freeMem: 8 * GB }, prefs: { maxRAMuse: 70, numberOfHistoryStates: 20 }, docs: [d] });
check("PC saudavel: sem avisos de RAM/historico", !has(r, /RAM total baixa/) && !has(r, /Histórico com/) && has(r, /Nenhum problema evidente/));
r = buildRecommendations({ system: { totalMem: 16 * GB, freeMem: 1 * GB }, prefs: {}, docs: [] });
check("RAM livre < 15% gera aviso", has(r, /Pouca RAM livre/));
r = buildRecommendations({ system: { totalMem: 16 * GB, freeMem: 8 * GB }, prefs: { maxRAMuse: 95 }, docs: [] });
check("maxRAMuse 95% gera aviso", has(r, /95%/));
r = buildRecommendations({ system: { totalMem: 16 * GB, freeMem: 8 * GB }, prefs: { maxRAMuse: 40 }, docs: [] });
check("maxRAMuse 40% com 16 GB sugere aumentar", has(r, /limitado a 40%/));
r = buildRecommendations({ system: { totalMem: 16 * GB, freeMem: 8 * GB }, prefs: { numberOfHistoryStates: 200 }, docs: [] });
check("200 estados de historico gera dica", has(r, /200 estados/));
const bigDoc = analyzeDocument({ name: "grande", width: 10000, height: 8000, modeRaw: "RGB", bitsRaw: "16", topLevelLayers: 5 });
r = buildRecommendations({ system: { totalMem: 16 * GB, freeMem: 8 * GB }, prefs: { imageCacheLevels: 2 }, docs: [bigDoc] });
check("80 MP gera aviso de documento grande", has(r, /Documento grande/));
check("16 bits gera dica", has(r, /16 bits/));
check("cache baixo + doc grande/poucas camadas gera dica", has(r, /Cache de imagem em 2/));
const layered = analyzeDocument({ name: "camadas", width: 1000, height: 1000, modeRaw: "RGB", bitsRaw: "8", topLevelLayers: 150 });
r = buildRecommendations({ system: {}, prefs: {}, docs: [layered] });
check("150 camadas gera aviso", has(r, /Muitas camadas/));
r = buildRecommendations({ system: {}, prefs: {}, docs: [] });
check("sem documentos informa", has(r, /Nenhum documento aberto/));

// formatacao
check("formatBytes GB", formatBytes(16 * GB) === "16.0 GB");
check("formatBytes invalido => indisponivel", formatBytes(null) === "indisponível" && formatBytes(NaN) === "indisponível");

// fora do Photoshop o diagnostico completo nao quebra e nao inventa dados do PS
const full = runDiagnostics();
check("runDiagnostics fora do PS: prefs indisponiveis", full.prefs.available === false && full.docsAvailable === false);
check("runDiagnostics devolve recomendacoes e limitacoes", full.recommendations.length > 0 && full.unavailable.length === 4);

console.log(failed === 0 ? "\nTodos os testes passaram." : "\n" + failed + " teste(s) falharam.");
process.exit(failed === 0 ? 0 : 1);
