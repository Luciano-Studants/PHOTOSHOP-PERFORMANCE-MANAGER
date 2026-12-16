"use strict";

// Ponto unico que liga a logica (core) aos servicos reais do Photoshop/UXP.
const ps = require("../services/photoshop-service.js");
const storage = require("../services/storage-service.js");
const fs = require("../services/fs-service.js");
const { createSettingsStore } = require("./settings.js");

const settings = createSettingsStore(storage);

const deps = {
  prefs: { set: ps.setPerformancePreferences },
  settings,
  ps: { purge: ps.purgeViaMenu, countHistoryStates: ps.countHistoryStates, countDocuments: ps.countDocuments },
  fs
};

module.exports = { deps, settings };
