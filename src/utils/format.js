"use strict";

/** Bytes -> texto legivel. Valor invalido vira "indisponível" (nunca um numero inventado). */
function formatBytes(n) {
  if (typeof n !== "number" || !isFinite(n) || n < 0) return "indisponível";
  const gb = n / 1073741824;
  if (gb >= 1) return gb.toFixed(1) + " GB";
  return (n / 1048576).toFixed(0) + " MB";
}

function formatNumber(n, suffix) {
  if (typeof n !== "number" || !isFinite(n)) return "indisponível";
  return String(n) + (suffix || "");
}

function pad(n) {
  return n < 10 ? "0" + n : String(n);
}

/** Data/hora local legivel (dd/mm hh:mm). */
function formatTime(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "data desconhecida";
  return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
}

const NAMES = { economico: "Econômico", equilibrado: "Equilibrado", desempenho: "Desempenho", personalizado: "Personalizado" };
function profileName(id) {
  return NAMES[id] || String(id);
}

module.exports = { formatBytes, formatNumber, formatTime, profileName };
