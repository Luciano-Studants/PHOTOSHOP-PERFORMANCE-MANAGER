"use strict";

const { isVersionAtLeast } = require("../utils/validation.js");

// Versao minima definida na Fase 1 (preferencias do Photoshop exigem 24.0).
const MIN_PHOTOSHOP_VERSION = "24.0.0";

function attempt(fn) {
  try {
    const v = fn();
    return v === undefined ? null : v;
  } catch (e) {
    return null;
  }
}

function getApp() {
  try {
    return require("photoshop").app;
  } catch (e) {
    return null;
  }
}

/**
 * Le informacoes reais do ambiente (APIs documentadas: require("uxp").host e .versions).
 * Qualquer campo que nao puder ser lido volta como null, nunca como valor inventado.
 */
function getHostInfo() {
  const info = { appName: null, appVersion: null, uxpVersion: null, pluginVersion: null, supported: null };
  try {
    const { host, versions } = require("uxp");
    info.appName = host && host.name ? String(host.name) : null;
    info.appVersion = host && host.version ? String(host.version) : null;
    info.uxpVersion = versions && versions.uxp ? String(versions.uxp) : null;
    info.pluginVersion = versions && versions.plugin ? String(versions.plugin) : null;
  } catch (e) {
    /* fora do Photoshop: campos ficam null */
  }
  info.supported = info.appVersion ? isVersionAtLeast(info.appVersion, MIN_PHOTOSHOP_VERSION) : null;
  return info;
}

/**
 * Preferencias de desempenho/historico (app.preferences, PS 24.0+; leitura documentada).
 * Cada campo e lido separadamente; falha => null.
 */
function getPerformancePreferences() {
  const app = getApp();
  if (!app) return { available: false };
  return {
    available: true,
    maxRAMuse: attempt(() => app.preferences.performance.maxRAMuse),
    imageCacheLevels: attempt(() => app.preferences.performance.imageCacheLevels),
    numberOfHistoryStates: attempt(() => app.preferences.history.numberOfHistoryStates)
  };
}

/**
 * Documentos abertos (app.documents: length e acesso por indice; propriedades name, width,
 * height, resolution, mode, bitsPerChannel, layers, saved — todas somente leitura aqui).
 * Mode e bitsPerChannel sao devolvidos como texto bruto; a interpretacao fica em core/diagnostics.
 */
function getOpenDocuments() {
  const app = getApp();
  if (!app) return { available: false, documents: [] };
  const list = [];
  const count = attempt(() => app.documents.length);
  if (typeof count !== "number") return { available: false, documents: [] };
  for (let i = 0; i < count; i++) {
    const d = attempt(() => app.documents[i]);
    if (!d) continue;
    list.push({
      name: attempt(() => String(d.name)),
      width: attempt(() => d.width),
      height: attempt(() => d.height),
      resolution: attempt(() => d.resolution),
      modeRaw: attempt(() => String(d.mode)),
      bitsRaw: attempt(() => String(d.bitsPerChannel)),
      topLevelLayers: attempt(() => d.layers.length),
      saved: attempt(() => d.saved)
    });
  }
  return { available: true, documents: list };
}

/**
 * Grava preferencias (app.preferences, leitura/escrita documentadas para PS 24.0+).
 * A documentacao nao diz se a escrita exige escopo modal; por seguranca, usa executeAsModal quando existir.
 * Depois de gravar, LE de volta cada valor para confirmar (nada e dado como aplicado sem conferir).
 * Retorna { key: { ok, value, verified, error } }.
 */
async function setPerformancePreferences(values) {
  const app = getApp();
  const results = {};
  const keys = Object.keys(values);
  if (!app) {
    keys.forEach((k) => { results[k] = { ok: false, value: null, verified: false, error: "Photoshop não acessível." }; });
    return results;
  }
  const setters = {
    maxRAMuse: (v) => { app.preferences.performance.maxRAMuse = v; },
    imageCacheLevels: (v) => { app.preferences.performance.imageCacheLevels = v; },
    numberOfHistoryStates: (v) => { app.preferences.history.numberOfHistoryStates = v; }
  };

  const run = async () => {
    keys.forEach((k) => {
      try {
        if (!setters[k]) throw new Error("Parâmetro não suportado: " + k);
        setters[k](values[k]);
        results[k] = { ok: true, value: null, verified: false, error: null };
      } catch (e) {
        results[k] = { ok: false, value: null, verified: false, error: e && e.message ? e.message : String(e) };
      }
    });
  };

  try {
    const core = require("photoshop").core;
    if (core && typeof core.executeAsModal === "function") {
      await core.executeAsModal(run, { commandName: "PPM: aplicar configurações" });
    } else {
      await run();
    }
  } catch (e) {
    const msg = e && e.message ? e.message : String(e);
    keys.forEach((k) => {
      if (!results[k]) results[k] = { ok: false, value: null, verified: false, error: msg };
    });
  }

  const after = getPerformancePreferences();
  keys.forEach((k) => {
    if (!results[k]) results[k] = { ok: false, value: null, verified: false, error: "Sem resultado." };
    results[k].value = after[k] === undefined ? null : after[k];
    results[k].verified = results[k].ok && after[k] === values[k];
  });
  return results;
}

/** Soma dos estados de historico de todos os documentos abertos (null se nao puder ler). */
async function countDocuments() {
  const app = getApp();
  if (!app) return null;
  const n = attempt(() => app.documents.length);
  return typeof n === "number" ? n : null;
}

async function countHistoryStates() {
  const app = getApp();
  if (!app) return null;
  const n = attempt(() => app.documents.length);
  if (typeof n !== "number") return null;
  let total = 0;
  for (let i = 0; i < n; i++) {
    const c = attempt(() => app.documents[i].historyStates.length);
    if (typeof c !== "number") return null;
    total += c;
  }
  return total;
}

// ---- Limpeza pelo MENU do Photoshop (Editar > Descartar/Purge > ...) ----
// Le a arvore de menus em tempo de execucao (os IDs de comando variam entre versoes/maquinas) e aciona o item
// com core.performMenuCommand, que e o que o clique no menu faz. Os titulos sao localizados: casamos pt-BR e en.
const MENU_TITLES = {
  edit: /^(edit|editar)$/i,
  purge: /^(purge|descartar|limpar)$/i,
  histories: /^(histories|hist[óo]ricos)$/i,
  clipboard: /^(clipboard|[áa]rea de transfer[êe]ncia)$/i
};

function menuTitle(item) {
  const t = item && (item.title || item.name);
  return typeof t === "string" ? t.replace(/&/g, "").replace(/\.\.\.$|…$/, "").trim() : "";
}

function findMenu(items, re) {
  if (!Array.isArray(items)) return null;
  for (let i = 0; i < items.length; i++) if (re.test(menuTitle(items[i]))) return items[i];
  return null;
}

/** Localiza o item de menu de limpeza. Devolve { command, path } ou { error, seen }. */
async function findPurgeMenuItem(kind, ps) {
  const r = await ps.action.batchPlay(
    [{ _obj: "get", _target: [{ _property: "menuBarInfo" }, { _ref: "application", _enum: "ordinal", _value: "targetEnum" }] }],
    {}
  );
  const bar = r && r[0] && r[0].menuBarInfo;
  const top = bar && bar.submenu;
  if (!Array.isArray(top)) return { error: "Não foi possível ler a árvore de menus do Photoshop.", seen: [] };
  const edit = findMenu(top, MENU_TITLES.edit);
  const purge = edit && findMenu(edit.submenu, MENU_TITLES.purge);
  if (!purge || !Array.isArray(purge.submenu)) {
    return { error: "Menu Editar > Descartar não encontrado.", seen: (edit && Array.isArray(edit.submenu) ? edit.submenu : top).map(menuTitle) };
  }
  const item = findMenu(purge.submenu, MENU_TITLES[kind]);
  if (!item || typeof item.command !== "number") {
    return { error: "Item do submenu Descartar não encontrado.", seen: purge.submenu.map(menuTitle) };
  }
  return { command: item.command, title: menuTitle(item) };
}

/** Aciona Editar > Descartar > Históricos/Área de transferência. Retorna { ok, error, title }. */
async function purgeViaMenu(kind) {
  if (kind !== "histories" && kind !== "clipboard") return { ok: false, error: "Tipo de limpeza não suportado: " + kind };
  let ps;
  try {
    ps = require("photoshop");
  } catch (e) {
    return { ok: false, error: "Módulo photoshop indisponível." };
  }
  try {
    const found = await findPurgeMenuItem(kind, ps);
    if (found.error) return { ok: false, error: found.error + " Itens vistos: " + found.seen.join(", ") };
    const opts = { commandID: found.command, kcanDispatchWhileModal: true, _isCommand: false };
    if (typeof ps.core.getMenuCommandState === "function") {
      const enabled = await ps.core.getMenuCommandState({ commandID: found.command });
      if (enabled === false) return { ok: false, error: "\"" + found.title + "\" está desativado no menu agora (provavelmente não há nada para limpar).", title: found.title };
    }
    const errs = [];
    try {
      await ps.core.performMenuCommand(opts);
      return { ok: true, error: null, title: found.title, via: "menu" };
    } catch (e) {
      errs.push("direto: " + (e && e.message ? e.message : String(e)));
    }
    try {
      await ps.core.executeAsModal(async () => { await ps.core.performMenuCommand(opts); }, { commandName: "PPM: limpar " + kind });
      return { ok: true, error: null, title: found.title, via: "menu+modal" };
    } catch (e) {
      errs.push("modal: " + (e && e.message ? e.message : String(e)));
    }
    return { ok: false, error: errs.join(" | "), title: found.title };
  } catch (e) {
    return { ok: false, error: e && e.message ? e.message : String(e) };
  }
}


module.exports = { getHostInfo, getPerformancePreferences, getOpenDocuments, setPerformancePreferences, countHistoryStates, countDocuments, purgeViaMenu, MIN_PHOTOSHOP_VERSION };
