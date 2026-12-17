"use strict";

const { getSystemInfo } = require("../services/system-service.js");
const { getHostInfo, getPerformancePreferences, getOpenDocuments } = require("../services/photoshop-service.js");

const GB = 1073741824;

// ---- Interpretacao de valores brutos (texto devolvido pelo Photoshop) ----

/** Bits por canal a partir do texto bruto (ex.: "8", "16", "32"/nomes por extenso). null se desconhecido. */
function parseBits(raw) {
  if (typeof raw !== "string") return null;
  const s = raw.toLowerCase();
  if (s.indexOf("32") >= 0 || s.indexOf("thirtytwo") >= 0) return 32;
  if (s.indexOf("16") >= 0 || s.indexOf("sixteen") >= 0) return 16;
  if (/(^|\D)8($|\D)/.test(s) || s.indexOf("eight") >= 0) return 8;
  if (/(^|\D)1($|\D)/.test(s) || /\bone\b/.test(s)) return 1;
  return null;
}

/** Numero de canais de cor a partir do modo (texto bruto). null se desconhecido. */
function parseChannels(raw) {
  if (typeof raw !== "string") return null;
  const s = raw.toLowerCase();
  if (s.indexOf("cmyk") >= 0) return 4;
  if (s.indexOf("rgb") >= 0) return 3;
  if (s.indexOf("lab") >= 0) return 3;
  if (s.indexOf("gray") >= 0 || s.indexOf("grey") >= 0) return 1;
  if (s.indexOf("bitmap") >= 0 || s.indexOf("index") >= 0 || s.indexOf("duotone") >= 0) return 1;
  return null;
}

/** Enriquece um documento com valores calculados a partir de dados lidos. */
function analyzeDocument(d) {
  const w = typeof d.width === "number" ? d.width : null;
  const h = typeof d.height === "number" ? d.height : null;
  const megapixels = w !== null && h !== null ? (w * h) / 1000000 : null;
  const bits = parseBits(d.bitsRaw);
  const channels = parseChannels(d.modeRaw);
  // Estimativa: UMA camada do tamanho total do documento, sem canal alfa.
  const estimatedLayerBytes =
    w !== null && h !== null && bits !== null && channels !== null ? w * h * channels * (bits / 8) : null;
  return Object.assign({}, d, { megapixels, bits, channels, estimatedLayerBytes });
}

// ---- Regras de recomendacao (heuristicas do PPM; cada uma explica o motivo) ----

function buildRecommendations(input) {
  const out = [];
  const sys = input.system || {};
  const prefs = input.prefs || {};
  const docs = input.docs || [];
  const add = (level, text) => out.push({ level, text });

  if (typeof sys.totalMem === "number") {
    const totalGB = sys.totalMem / GB;
    if (totalGB < 6) {
      add("warn", "RAM total baixa (" + totalGB.toFixed(1) + " GB). Com pouca RAM o Photoshop recorre muito ao disco de rascunho; " +
        "mantenha poucos documentos abertos e poucos estados de histórico. (Referência do PPM: abaixo de 6 GB.)");
    } else if (totalGB <= 8.5) {
      add("info", "RAM limitada (" + totalGB.toFixed(1) + " GB; computadores de 8 GB aparecem com cerca de 7,9 GB). " +
        "Com pouca RAM o Photoshop recorre mais ao disco de rascunho; mantenha poucos documentos abertos e poucos estados de histórico.");
    }
    if (typeof sys.freeMem === "number" && sys.freeMem / sys.totalMem < 0.15) {
      add("warn", "Pouca RAM livre no sistema agora (" + ((sys.freeMem / sys.totalMem) * 100).toFixed(0) +
        "%). Feche outros programas antes de trabalhar com arquivos grandes.");
    }
  }

  if (typeof prefs.maxRAMuse === "number") {
    if (prefs.maxRAMuse > 72) {
      add("info", "O Photoshop está autorizado a usar " + prefs.maxRAMuse + "% da RAM disponível a ele. Compare com o \"Intervalo Ideal\" mostrado em Editar > Preferências > Desempenho " +
        "(em um computador de 8 GB ele indicou cerca de 55%–72%). Acima disso há pouca folga para o sistema. Alterar exige reiniciar o Photoshop.");
    } else if (prefs.maxRAMuse < 55 && typeof sys.totalMem === "number" && sys.totalMem / GB >= 6) {
      add("info", "O Photoshop está limitado a " + prefs.maxRAMuse + "% da RAM disponível. Subir para perto de 55%–72% costuma ajudar; " +
        "alterar exige reiniciar o Photoshop. (A aba Otimização faz isso com a sua confirmação.)");
    }
  }

  if (typeof prefs.numberOfHistoryStates === "number" && prefs.numberOfHistoryStates > 50) {
    add("info", "Histórico com " + prefs.numberOfHistoryStates + " estados. Cada estado ocupa RAM/disco; em computadores limitados, 25 ou menos é uma referência comum.");
  }

  const big = docs.filter((d) => d.megapixels !== null && d.megapixels >= 50);
  const manyLayers = docs.filter((d) => typeof d.topLevelLayers === "number" && d.topLevelLayers >= 100);
  const deep = docs.filter((d) => d.bits === 16 || d.bits === 32);

  big.forEach((d) => add("warn", "Documento grande: \"" + d.name + "\" (" + d.megapixels.toFixed(0) + " MP). Documentos grandes consomem muita RAM; considere reduzir a resolução se for apenas para tela."));
  manyLayers.forEach((d) => add("warn", "Muitas camadas no nível superior: \"" + d.name + "\" (" + d.topLevelLayers + "). Agrupe ou mescle camadas que não precisam mais de edição."));
  deep.forEach((d) => add("info", "\"" + d.name + "\" usa " + d.bits + " bits por canal, o que multiplica o uso de memória em relação a 8 bits. Use apenas se necessário."));

  if (typeof prefs.imageCacheLevels === "number") {
    const largeFewLayers = docs.some((d) => d.megapixels !== null && d.megapixels >= 50 && typeof d.topLevelLayers === "number" && d.topLevelLayers <= 10);
    const smallManyLayers = docs.some((d) => d.megapixels !== null && d.megapixels < 10 && typeof d.topLevelLayers === "number" && d.topLevelLayers >= 30);
    if (largeFewLayers && prefs.imageCacheLevels < 4) {
      add("info", "Cache de imagem em " + prefs.imageCacheLevels + " nível(is) com documentos grandes e poucas camadas. A documentação da Adobe indica mais níveis nesse caso (exige reiniciar).");
    }
    if (smallManyLayers && prefs.imageCacheLevels > 4) {
      add("info", "Cache de imagem em " + prefs.imageCacheLevels + " níveis com documentos pequenos e muitas camadas. A documentação da Adobe indica menos níveis nesse caso (exige reiniciar).");
    }
  }

  if (docs.length === 0) {
    add("info", "Nenhum documento aberto. Abra os arquivos de trabalho e execute o diagnóstico novamente para analisá-los.");
  }
  if (out.length === 0) {
    add("info", "Nenhum problema evidente encontrado com os dados que o plugin consegue ler.");
  }
  return out;
}

/**
 * O que o UXP sozinho NAO consegue ler. Estes itens vem do componente auxiliar do Windows
 * (aba Monitor > "Coletar dados do Windows"), nao deste diagnostico.
 */
function unavailableItems() {
  return [
    "Placa de vídeo (GPU)",
    "Espaço livre em disco",
    "RAM usada pelo próprio Photoshop",
    "Uso de CPU em tempo real"
  ];
}

/** Coleta tudo e devolve um relatorio. Nenhuma alteracao e feita no Photoshop. */
function runDiagnostics() {
  const system = getSystemInfo();
  const host = getHostInfo();
  const prefs = getPerformancePreferences();
  const docResult = getOpenDocuments();
  const docs = docResult.documents.map(analyzeDocument);
  return {
    time: new Date().toISOString(),
    host,
    system,
    prefs,
    docsAvailable: docResult.available,
    docs,
    recommendations: buildRecommendations({ system, prefs, docs }),
    unavailable: unavailableItems()
  };
}

module.exports = { parseBits, parseChannels, analyzeDocument, buildRecommendations, unavailableItems, runDiagnostics };
