"use strict";

// Validacao e interpretacao do relatorio gerado pelo componente auxiliar (sistema.json).
// Tudo que nao passar na validacao vira null/ausente: nada e inventado.

const GB = 1073741824;
const MAX_AGE_SEC = 300; // relatorio mais velho que isso e mostrado como "desatualizado"

function isNum(v) { return typeof v === "number" && isFinite(v); }

/** Interpreta o texto do sistema.json. Devolve { ok, report, error }. */
function parseReport(text, nowMs) {
  if (typeof text !== "string" || !text.length) return { ok: false, error: "relatório vazio." };
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text; // PowerShell 5.1 grava BOM
  let raw;
  try {
    raw = JSON.parse(clean);
  } catch (e) {
    return { ok: false, error: "relatório ilegível (JSON inválido)." };
  }
  if (!raw || typeof raw !== "object" || raw.schema !== 1) return { ok: false, error: "versão de relatório não reconhecida." };
  const t = new Date(raw.collectedAt).getTime();
  if (typeof raw.collectedAt !== "string" || !isFinite(t)) return { ok: false, error: "relatório sem data de coleta válida." };

  const arr = (v) => (Array.isArray(v) ? v : v && typeof v === "object" ? [v] : []); // ConvertTo-Json achata arrays de 1 item em alguns casos
  const gpus = arr(raw.gpus).filter((g) => g && typeof g.name === "string" && g.name.length).map((g) => ({
    name: g.name,
    driverVersion: typeof g.driverVersion === "string" && g.driverVersion ? g.driverVersion : null,
    adapterRamBytes: isNum(g.adapterRamBytes) && g.adapterRamBytes > 0 ? g.adapterRamBytes : null
  }));
  const disks = arr(raw.disks).filter((d) => d && typeof d.drive === "string" && isNum(d.sizeBytes) && d.sizeBytes > 0 && isNum(d.freeBytes) && d.freeBytes >= 0 && d.freeBytes <= d.sizeBytes)
    .map((d) => ({ drive: d.drive, sizeBytes: d.sizeBytes, freeBytes: d.freeBytes, freePct: Math.round((d.freeBytes / d.sizeBytes) * 100) }));
  const cpuLoad = raw.cpu && isNum(raw.cpu.loadPercent) && raw.cpu.loadPercent >= 0 && raw.cpu.loadPercent <= 100 ? Math.round(raw.cpu.loadPercent) : null;
  let photoshop = null;
  if (raw.photoshop && typeof raw.photoshop.running === "boolean") {
    photoshop = {
      running: raw.photoshop.running,
      workingSetBytes: isNum(raw.photoshop.workingSetBytes) && raw.photoshop.workingSetBytes > 0 ? raw.photoshop.workingSetBytes : null,
      privateBytes: isNum(raw.photoshop.privateBytes) && raw.photoshop.privateBytes > 0 ? raw.photoshop.privateBytes : null
    };
  }
  const errors = arr(raw.errors).filter((e) => typeof e === "string").slice(0, 10);
  const ageSec = isNum(nowMs) ? Math.max(0, Math.round((nowMs - t) / 1000)) : null;
  return {
    ok: true,
    report: { collectedAt: new Date(t).toISOString(), ageSec, stale: ageSec !== null && ageSec > MAX_AGE_SEC, gpus, disks, cpuLoad, photoshop, errors }
  };
}

/** Avisos de pouco espaco em disco (rascunho do Photoshop precisa de espaco livre). */
function diskWarnings(disks) {
  const out = [];
  (disks || []).forEach((d) => {
    if (d.freeBytes < 10 * GB || d.freePct < 10) out.push("Disco " + d.drive + " com pouco espaço livre; o disco de rascunho do Photoshop pode encher.");
  });
  return out;
}

module.exports = { MAX_AGE_SEC, parseReport, diskWarnings };
