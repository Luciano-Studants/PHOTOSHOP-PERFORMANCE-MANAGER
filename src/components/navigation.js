"use strict";

const { el } = require("./ui.js");
const { safe } = require("../utils/error-handler.js");
const logger = require("../utils/logger.js");

/**
 * Navegacao simples por abas. Cada secao: { id, label, render() -> HTMLElement }.
 * Apenas a secao ativa existe no DOM (economia de recursos).
 */
function createNavigation(navElement, viewElement, sections) {
  const buttons = {};
  let currentId = null;

  function disposeCurrent() {
    const cur = sections.find((x) => x.id === currentId);
    if (cur && typeof cur.dispose === "function") safe("encerrar seção", () => cur.dispose());
  }

  function show(id) {
    const section = sections.find((s) => s.id === id);
    if (!section) return;
    disposeCurrent();
    currentId = id;
    Object.keys(buttons).forEach((k) => {
      buttons[k].className = k === id ? "active" : "";
    });
    safe("abrir seção " + section.label, () => {
      while (viewElement.firstChild) viewElement.removeChild(viewElement.firstChild);
      viewElement.appendChild(section.render());
      logger.info("Seção aberta: " + section.label);
    });
  }

  sections.forEach((s) => {
    const b = el("button", "", s.label);
    b.addEventListener("click", () => show(s.id));
    buttons[s.id] = b;
    navElement.appendChild(b);
  });

  return { show, current: () => currentId, dispose: disposeCurrent, refresh: () => show(currentId) };
}

module.exports = { createNavigation };
