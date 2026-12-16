"use strict";

// Logica pura do monitor (sem DOM/UXP): calculos e validacao do intervalo de atualizacao.

// 0 = somente manual (padrao). Intervalos curtos demais sao proibidos: o monitor nao pode virar fonte de lentidao.
const INTERVALS = [0, 5, 10, 30, 60];
const LOW_FREE_PCT = 15; // mesmo limiar usado no diagnostico

function normalizeInterval(v) {
  return typeof v === "number" && INTERVALS.indexOf(v) !== -1 ? v : 0;
}

/** Calculos de memoria a partir de total/livre em bytes. Valores invalidos => null (nunca inventados). */
function computeMemory(total, free) {
  if (typeof total !== "number" || typeof free !== "number" || !isFinite(total) || !isFinite(free) || total <= 0 || free < 0 || free > total) {
    return null;
  }
  const used = total - free;
  const freePct = (free / total) * 100;
  return {
    total,
    free,
    used,
    freePct: Math.round(freePct),
    usedPct: Math.round(100 - freePct),
    low: freePct < LOW_FREE_PCT
  };
}

/** Guarda o menor valor de RAM livre visto desde que o painel foi carregado. */
function trackMinFree(prevMin, free) {
  if (typeof free !== "number" || !isFinite(free)) return prevMin;
  return prevMin === null || free < prevMin ? free : prevMin;
}

module.exports = { INTERVALS, LOW_FREE_PCT, normalizeInterval, computeMemory, trackMinFree };
