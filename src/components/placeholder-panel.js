"use strict";

const { el, card } = require("./ui.js");

/**
 * Painel de uma secao ainda nao implementada. Mostra apenas o que a secao fara
 * e em qual fase sera entregue. Nao exibe nenhum dado ou botao falso.
 */
function create(def) {
  return {
    render() {
      const root = el("div");
      root.appendChild(el("h2", null, def.title));
      const c = card("Em desenvolvimento — " + def.phase);
      def.items.forEach((t) => c.appendChild(el("div", null, "• " + t)));
      root.appendChild(c);
      if (def.limitation) {
        const l = card("Limitação conhecida (Fase 1)");
        l.appendChild(el("div", "muted", def.limitation));
        root.appendChild(l);
      }
      return root;
    }
  };
}

module.exports = { create };
