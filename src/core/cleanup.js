"use strict";

// Regras de limpeza. Logica pura: o acesso real a pastas/Photoshop entra por "deps".

// Nome dos arquivos de rascunho (scratch) do Photoshop no Windows: "Photoshop Temp" + numeros.
const SCRATCH_NAME_RE = /^Photoshop Temp\d+$/i;
// Um arquivo so e considerado "provavel orfao" se nao foi modificado ha pelo menos este tempo.
const MIN_ORPHAN_AGE_HOURS = 24;

/**
 * Classifica um arquivo encontrado na pasta escolhida.
 * item: { name, size (bytes|null), mtimeMs (ms|null) }
 * Devolve null se o nome NAO for de rascunho do Photoshop (nunca tocamos em outros arquivos).
 */
function classifyTempFile(item, nowMs) {
  if (!item || typeof item.name !== "string" || !SCRATCH_NAME_RE.test(item.name)) return null;
  const size = typeof item.size === "number" && item.size >= 0 ? item.size : null;
  const mtime = typeof item.mtimeMs === "number" && isFinite(item.mtimeMs) ? item.mtimeMs : null;
  const ageHours = mtime === null ? null : (nowMs - mtime) / 3600000;
  let status;
  let deletable = false;
  if (ageHours === null || size === null) {
    status = "idade ou tamanho desconhecidos — não pode ser excluído";
  } else if (ageHours >= MIN_ORPHAN_AGE_HOURS) {
    status = "provável órfão (sem modificação há " + Math.floor(ageHours) + " h)";
    deletable = true;
  } else {
    status = "recente — pode estar em uso pelo Photoshop";
  }
  return { name: item.name, size, mtimeMs: mtime, ageHours, status, deletable, entry: item.entry };
}

function summarize(files) {
  let totalBytes = 0;
  let deletableBytes = 0;
  let deletableCount = 0;
  files.forEach((f) => {
    if (typeof f.size === "number") totalBytes += f.size;
    if (f.deletable) {
      deletableCount++;
      if (typeof f.size === "number") deletableBytes += f.size;
    }
  });
  return { count: files.length, totalBytes, deletableCount, deletableBytes };
}

/**
 * Exclui os arquivos escolhidos, um a um. Defesa em profundidade: reclassifica cada arquivo
 * no momento da exclusao e IGNORA qualquer um que nao seja "rascunho + provavel orfao".
 * deps.fs.deleteEntry(entry) deve lancar erro se a exclusao falhar (ex.: arquivo em uso).
 */
async function deleteTempFiles(files, deps, nowMs) {
  const results = [];
  let freed = 0;
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const c = classifyTempFile({ name: f.name, size: f.size, mtimeMs: f.mtimeMs, entry: f.entry }, nowMs);
    if (!c || !c.deletable) {
      results.push({ name: f.name, ok: false, skipped: true, error: "ignorado: não é um rascunho provavelmente órfão." });
      continue;
    }
    try {
      await deps.fs.deleteEntry(f.entry);
      freed += c.size;
      results.push({ name: f.name, ok: true, bytes: c.size });
    } catch (e) {
      results.push({ name: f.name, ok: false, error: e && e.message ? e.message : String(e) });
    }
  }
  return { results, freedBytes: freed, okCount: results.filter((r) => r.ok).length };
}

/**
 * Limpa memoria do Photoshop pelo menu Editar > Descartar (nenhum arquivo e apagado).
 * kinds: ["histories", "clipboard"]. deps.ps.purge(kind) -> {ok, error}; deps.ps.countHistoryStates() -> n|null.
 * Para "histories" o sucesso so e confirmado se a contagem de estados cair.
 */
async function purgeMemory(kinds, deps) {
  const out = [];
  for (let i = 0; i < kinds.length; i++) {
    const kind = kinds[i];
    const before = kind === "histories" ? await deps.ps.countHistoryStates() : null;
    const r = await deps.ps.purge(kind);
    const after = kind === "histories" && r.ok ? await deps.ps.countHistoryStates() : null;
    let ok = !!r.ok;
    let error = r.error || null;
    let note = null;
    if (ok && kind === "histories" && before !== null && after !== null && after >= before) {
      // Cada documento aberto mantem ~2 itens mesmo "vazio" (snapshot + estado atual): observado no Photoshop 24.7.1
      // (8 -> 2 com um documento). Se ja estava nesse minimo, nao havia o que limpar.
      const docs = typeof deps.ps.countDocuments === "function" ? await deps.ps.countDocuments() : null;
      const floor = 2 * (typeof docs === "number" && docs > 0 ? docs : 1);
      if (before <= floor) {
        note = "já estava no mínimo (" + before + "); não havia o que limpar.";
      } else {
        ok = false;
        error = "o Photoshop aceitou o comando, mas os estados de histórico não diminuíram (" + before + " → " + after + ").";
      }
    }
    out.push({ kind, ok, error, note, before, after });
  }
  return out;
}

module.exports = { SCRATCH_NAME_RE, MIN_ORPHAN_AGE_HOURS, classifyTempFile, summarize, deleteTempFiles, purgeMemory };
