"use strict";

const GB = 1073741824;

// Parametros que o plugin consegue LER e ALTERAR (documentados na Fase 1: PreferencesPerformance e PreferencesHistory).
const LIMITS = {
  maxRAMuse: { label: "RAM máxima do Photoshop", unit: "%", min: 2, max: 99, restart: true },
  imageCacheLevels: { label: "Níveis de cache de imagem", unit: "", min: 1, max: 8, restart: true },
  numberOfHistoryStates: { label: "Estados de histórico", unit: "", min: 1, max: 1000, restart: null } // null = nao confirmado
};
const KEYS = Object.keys(LIMITS);

const PROFILES = [
  { id: "economico", name: "Econômico", desc: "Usa menos RAM e menos cache, deixando mais memória para o sistema. Pode aumentar o uso do disco de rascunho e deixar o redesenho mais lento." },
  { id: "equilibrado", name: "Equilibrado", desc: "Meio-termo entre fluidez e consumo de recursos." },
  { id: "desempenho", name: "Desempenho", desc: "Permite ao Photoshop usar mais RAM e cache para maior fluidez. Deixa menos folga para outros programas." }
];

function validateValues(values) {
  const errors = [];
  const clean = {};
  KEYS.forEach((k) => {
    if (values[k] === undefined) return;
    const v = values[k];
    const L = LIMITS[k];
    if (typeof v !== "number" || !isFinite(v) || Math.floor(v) !== v) {
      errors.push(L.label + ": informe um número inteiro.");
    } else if (v < L.min || v > L.max) {
      errors.push(L.label + ": deve estar entre " + L.min + " e " + L.max + ".");
    } else {
      clean[k] = v;
    }
  });
  return { ok: errors.length === 0, errors, clean };
}

/**
 * Calcula os valores-alvo de um perfil para este computador.
 * ctx: { totalMem: bytes|null, docs: documentos ja analisados (megapixels, topLevelLayers) }
 * RAM desconhecida => tratada como limitada (escolha conservadora).
 */
function computeTargets(profileId, ctx) {
  const totalGB = ctx && typeof ctx.totalMem === "number" ? ctx.totalMem / GB : null;
  const lowRam = totalGB === null ? true : totalGB <= 8.5;
  const docs = (ctx && ctx.docs) || [];
  const manyLayers = docs.some((d) => typeof d.topLevelLayers === "number" && d.topLevelLayers >= 50);
  const bigFewLayers = docs.some((d) => d.megapixels !== null && d.megapixels >= 20 && typeof d.topLevelLayers === "number" && d.topLevelLayers <= 20);

  let values;
  let reasons;
  if (profileId === "economico") {
    values = { maxRAMuse: 55, imageCacheLevels: 2, numberOfHistoryStates: 10 };
    reasons = {
      maxRAMuse: "Início da faixa ideal que o Photoshop indica em Preferências > Desempenho (nesta máquina, 55%–72%): sobra mais RAM para o sistema.",
      imageCacheLevels: "Menos níveis de cache usam menos memória (redesenho mais lento).",
      numberOfHistoryStates: "Menos estados guardados consomem menos RAM/disco (menos passos de desfazer)."
    };
  } else if (profileId === "equilibrado") {
    values = { maxRAMuse: lowRam ? 65 : 68, imageCacheLevels: 4, numberOfHistoryStates: 20 };
    reasons = {
      maxRAMuse: "Meio da faixa ideal indicada pelo Photoshop, com folga para o sistema.",
      imageCacheLevels: "Valor intermediário (faixa 1–8).",
      numberOfHistoryStates: "20 estados mantêm desfazer útil sem custo alto."
    };
  } else if (profileId === "desempenho") {
    values = {
      maxRAMuse: lowRam ? 72 : 75,
      imageCacheLevels: manyLayers ? 4 : bigFewLayers ? 6 : 5,
      numberOfHistoryStates: 20
    };
    reasons = {
      maxRAMuse: lowRam ? "Topo da faixa ideal indicada pelo Photoshop (72% nesta máquina); mais que isso deixa pouca folga em um computador com pouca RAM." : "Perto do topo da faixa ideal do Photoshop.",
      imageCacheLevels: manyLayers ? "Há documentos com muitas camadas: menos níveis de cache (indicação da documentação da Adobe)."
        : bigFewLayers ? "Há documentos grandes com poucas camadas: mais níveis de cache (indicação da documentação da Adobe)."
        : "Valor padrão alto para fluidez.",
      numberOfHistoryStates: "20 estados: bom equilíbrio entre desfazer e consumo."
    };
  } else {
    return null;
  }
  return { values, reasons };
}

module.exports = { LIMITS, KEYS, PROFILES, validateValues, computeTargets };
