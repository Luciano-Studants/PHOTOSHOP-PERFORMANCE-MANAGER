"use strict";

// Registro interno em memoria, com limite fixo para nao consumir RAM.
const MAX_ENTRIES = 100;
const entries = [];

function add(level, message) {
  entries.push({ time: new Date().toISOString(), level, message: String(message) });
  if (entries.length > MAX_ENTRIES) entries.shift();
  try {
    // eslint-disable-next-line no-console
    (console[level] || console.log)("[PPM] " + message);
  } catch (e) {
    /* console indisponivel: ignorar */
  }
}

module.exports = {
  info: (m) => add("info", m),
  warn: (m) => add("warn", m),
  error: (m) => add("error", m),
  getEntries: () => entries.slice(),
  clear: () => { entries.length = 0; },
  MAX_ENTRIES
};
