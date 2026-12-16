"use strict";

const logger = require("./logger.js");

let bannerElement = null;

function setBanner(element) {
  bannerElement = element;
}

function showBanner(text, kind) {
  if (!bannerElement) return;
  bannerElement.textContent = text;
  bannerElement.className = "banner " + (kind || "error");
}

function clearBanner() {
  if (!bannerElement) return;
  bannerElement.textContent = "";
  bannerElement.className = "banner hidden";
}

/** Registra o erro e mostra uma mensagem clara ao usuario. */
function handleError(context, err) {
  const detail = err && err.message ? err.message : String(err);
  logger.error(context + ": " + detail);
  showBanner("Erro em \"" + context + "\": " + detail, "error");
}

/** Executa uma funcao (sincrona ou assincrona) sem deixar o painel quebrar. */
async function safe(context, fn) {
  try {
    return await fn();
  } catch (err) {
    handleError(context, err);
    return undefined;
  }
}

/** Captura erros nao tratados, quando o ambiente oferecer esses eventos. */
function installGlobalHandlers() {
  try {
    window.addEventListener("error", (e) => handleError("erro nao tratado", e.error || e.message));
    window.addEventListener("unhandledrejection", (e) => handleError("promessa rejeitada", e.reason));
  } catch (e) {
    logger.warn("Handlers globais de erro indisponiveis neste ambiente.");
  }
}

module.exports = { setBanner, showBanner, clearBanner, handleError, safe, installGlobalHandlers };
