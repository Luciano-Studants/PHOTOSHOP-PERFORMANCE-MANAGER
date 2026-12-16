"use strict";

const { validateValues, KEYS } = require("./profiles.js");
const { normalizeInterval } = require("./monitor.js");

const MAX_LOG = 20;

function defaultState() {
  return { schema: 1, custom: null, tempToken: null, monitorInterval: 0, log: [] };
}

/** Garante a forma do estado lido do disco (arquivo editado/corrompido nao quebra o plugin). */
function normalize(obj) {
  const s = defaultState();
  if (!obj || typeof obj !== "object") return s;
  if (obj.custom && typeof obj.custom === "object") {
    const v = validateValues(obj.custom);
    if (v.ok && KEYS.every((k) => v.clean[k] !== undefined)) s.custom = v.clean;
  }
  if (typeof obj.tempToken === "string" && obj.tempToken.length > 0 && obj.tempToken.length < 2000) {
    s.tempToken = obj.tempToken;
  }
  s.monitorInterval = normalizeInterval(obj.monitorInterval);
  if (Array.isArray(obj.log)) {
    s.log = obj.log.filter((e) => e && typeof e.id === "string" && Array.isArray(e.changes)).slice(-MAX_LOG);
  }
  return s;
}

function addEntry(state, entry) {
  let log = state.log.concat([entry]);
  if (log.length > MAX_LOG) log = log.slice(-MAX_LOG);
  return Object.assign({}, state, { log });
}

function replaceEntry(state, entry) {
  return Object.assign({}, state, { log: state.log.map((e) => (e.id === entry.id ? entry : e)) });
}

/** Ultima aplicacao que mudou algo e ainda nao foi restaurada. */
function lastActive(state) {
  for (let i = state.log.length - 1; i >= 0; i--) {
    const e = state.log[i];
    if (!e.restored && e.changes.some((c) => c.applied)) return e;
  }
  return null;
}

function setCustom(state, values) {
  const v = validateValues(values);
  if (!v.ok) return { ok: false, errors: v.errors };
  const missing = KEYS.filter((k) => v.clean[k] === undefined);
  if (missing.length) return { ok: false, errors: ["Preencha todos os campos."] };
  return { ok: true, state: Object.assign({}, state, { custom: v.clean }) };
}

function setTempToken(state, token) {
  return Object.assign({}, state, { tempToken: typeof token === "string" && token ? token : null });
}

function setMonitorInterval(state, sec) {
  return Object.assign({}, state, { monitorInterval: normalizeInterval(sec) });
}

/** Repositorio de configuracoes sobre um adaptador de armazenamento (readJson/writeJson). */
function createSettingsStore(storage) {
  return {
    async load() {
      const raw = await storage.readJson();
      return normalize(raw);
    },
    async save(state) {
      await storage.writeJson(state);
    }
  };
}

module.exports = { MAX_LOG, defaultState, normalize, addEntry, replaceEntry, lastActive, setCustom, setTempToken, setMonitorInterval, createSettingsStore };
