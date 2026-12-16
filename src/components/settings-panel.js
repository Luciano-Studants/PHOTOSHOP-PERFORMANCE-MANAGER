"use strict";

const { el, card, row } = require("./ui.js");
const { safe } = require("../utils/error-handler.js");
const { LIMITS, KEYS } = require("../core/profiles.js");
const { setCustom } = require("../core/settings.js");
const { settings } = require("../core/runtime.js");
const { getPerformancePreferences } = require("../services/photoshop-service.js");
const { formatTime, profileName } = require("../utils/format.js");

function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

function render() {
  const root = el("div");
  root.appendChild(el("h2", null, "Configurações"));
  const body = el("div");
  root.appendChild(body);

  async function draw() {
    await safe("carregar configurações", async () => {
      clear(body);
      let state;
      try {
        state = await settings.load();
      } catch (e) {
        body.appendChild(el("div", "warn", "Armazenamento do plugin indisponível: " + (e && e.message ? e.message : e)));
        return;
      }
      const prefs = getPerformancePreferences();

      // --- Perfil personalizado ---
      const cc = card("Perfil personalizado");
      cc.appendChild(el("div", "muted", "Defina os valores e salve. Depois, aplique-o na aba Otimização (com confirmação)."));
      const inputs = {};
      KEYS.forEach((k) => {
        const L = LIMITS[k];
        const r = el("div", "row");
        r.appendChild(el("span", "label", L.label + " (" + L.min + "–" + L.max + ")"));
        const inp = el("input", "field");
        inp.setAttribute("type", "text");
        const initial = state.custom ? state.custom[k] : prefs.available && typeof prefs[k] === "number" ? prefs[k] : "";
        inp.value = String(initial);
        inputs[k] = inp;
        r.appendChild(inp);
        cc.appendChild(r);
      });
      const msg = el("div", "muted", state.custom ? "Perfil personalizado salvo." : "Nenhum perfil personalizado salvo.");
      const save = el("button", "", "Salvar perfil personalizado");
      save.addEventListener("click", () => {
        safe("salvar perfil personalizado", async () => {
          const values = {};
          KEYS.forEach((k) => {
            const t = String(inputs[k].value).trim();
            values[k] = /^\d+$/.test(t) ? Number(t) : NaN;
          });
          const res = setCustom(state, values);
          if (!res.ok) {
            msg.textContent = res.errors.join(" ");
            msg.className = "warn";
            return;
          }
          await settings.save(res.state);
          state = res.state;
          msg.textContent = "Perfil personalizado salvo.";
          msg.className = "ok";
        });
      });
      cc.appendChild(el("div", null, " "));
      cc.appendChild(save);
      cc.appendChild(msg);
      body.appendChild(cc);

      // --- Registro de alteracoes feitas pelo plugin ---
      const lc = card("Registro de alterações do plugin");
      if (state.log.length === 0) {
        lc.appendChild(el("div", "muted", "Nenhuma alteração feita pelo plugin ainda."));
      } else {
        state.log.slice().reverse().forEach((e) => {
          const box = el("div", "card");
          box.appendChild(el("h3", null, formatTime(e.time) + " — " + profileName(e.profileId) + (e.restored ? " (restaurado)" : "")));
          e.changes.forEach((c) => {
            const label = LIMITS[c.key] ? LIMITS[c.key].label : c.key;
            box.appendChild(row(label, c.before + " → " + c.after + (c.applied ? "" : " (não aplicado)"), c.applied ? "" : "warn"));
          });
          lc.appendChild(box);
        });
      }
      body.appendChild(lc);
    });
  }

  draw();
  return root;
}

module.exports = { render };
