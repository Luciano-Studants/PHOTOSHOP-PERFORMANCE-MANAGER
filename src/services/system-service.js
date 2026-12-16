"use strict";

function attempt(fn) {
  try {
    const v = fn();
    return v === undefined ? null : v;
  } catch (e) {
    return null;
  }
}

/**
 * Informacoes reais do sistema via modulo "os" do UXP (documentado: platform, release,
 * arch, cpus, totalmem, freemem). Campo ilegivel => null.
 */
function getSystemInfo() {
  let os = null;
  try {
    os = require("os");
  } catch (e) {
    return { available: false };
  }
  const cpus = attempt(() => os.cpus());
  const first = Array.isArray(cpus) && cpus.length > 0 ? cpus[0] : null;
  const model = first && first.model ? String(first.model) : null;
  const speed = first && typeof first.speed === "number" && first.speed > 0 ? first.speed : null;
  return {
    available: true,
    platform: attempt(() => String(os.platform())),
    release: attempt(() => String(os.release())),
    arch: attempt(() => String(os.arch())),
    totalMem: attempt(() => os.totalmem()),
    freeMem: attempt(() => os.freemem()),
    cpuModel: model,
    cpuSpeedMHz: speed,
    cpuLogicalCores: Array.isArray(cpus) && cpus.length > 0 ? cpus.length : null
  };
}

module.exports = { getSystemInfo };
