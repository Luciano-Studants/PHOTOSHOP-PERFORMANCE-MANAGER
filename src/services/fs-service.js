"use strict";

// Acesso a pastas escolhidas pelo usuario (manifest: localFileSystem "request"). O plugin so enxerga
// a pasta que o usuario escolher no seletor do UXP; nada alem disso.

function lfs() {
  return require("uxp").storage.localFileSystem;
}

/** Abre o seletor de pasta. Devolve a pasta ou null se o usuario cancelar. */
async function pickFolder() {
  const f = await lfs().getFolder();
  return f || null;
}

async function tokenFor(folder) {
  try {
    return await lfs().createPersistentToken(folder);
  } catch (e) {
    return null;
  }
}

async function folderFromToken(token) {
  if (!token) return null;
  try {
    const f = await lfs().getEntryForPersistentToken(token);
    return f && f.isFolder ? f : null;
  } catch (e) {
    return null;
  }
}

/**
 * Lista SOMENTE arquivos cujo nome passa em nameFilter(name) (metadados so sao lidos para eles).
 * Devolve [{ name, size, mtimeMs, entry }]; campos ilegiveis ficam null (nunca inventados).
 */
async function listMatchingFiles(folder, nameFilter) {
  const entries = await folder.getEntries();
  const out = [];
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (!e || !e.isFile || !nameFilter(e.name)) continue;
    let size = null;
    let mtimeMs = null;
    try {
      const m = await e.getMetadata();
      if (m && typeof m.size === "number") size = m.size;
      if (m && m.dateModified !== undefined && m.dateModified !== null) {
        const t = new Date(m.dateModified).getTime();
        if (isFinite(t)) mtimeMs = t;
      }
    } catch (err) {
      /* metadados indisponiveis: fica null */
    }
    out.push({ name: e.name, size, mtimeMs, entry: e });
  }
  return out;
}

async function deleteEntry(entry) {
  await entry.delete(); // lanca erro se falhar (ex.: arquivo em uso/sem permissao)
}

module.exports = { pickFolder, tokenFor, folderFromToken, listMatchingFiles, deleteEntry };
