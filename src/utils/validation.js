"use strict";

/**
 * Interpreta uma versao no formato "24.7.1" (partes extras ou ausentes sao toleradas).
 * Retorna null se nao for possivel interpretar.
 */
function parseVersion(text) {
  if (typeof text !== "string") return null;
  const match = text.trim().match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?/);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2] || 0),
    patch: Number(match[3] || 0)
  };
}

/** true se a versao `current` for maior ou igual a `minimum` (ambas em texto). */
function isVersionAtLeast(current, minimum) {
  const a = parseVersion(current);
  const b = parseVersion(minimum);
  if (!a || !b) return false;
  if (a.major !== b.major) return a.major > b.major;
  if (a.minor !== b.minor) return a.minor > b.minor;
  return a.patch >= b.patch;
}

module.exports = { parseVersion, isVersionAtLeast };
