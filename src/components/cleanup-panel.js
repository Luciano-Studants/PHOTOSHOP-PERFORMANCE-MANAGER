"use strict";

const { el, card, row } = require("./ui.js");
const { safe } = require("../utils/error-handler.js");
const { classifyTempFile, summarize, deleteTempFiles, purgeMemory, SCRATCH_NAME_RE, MIN_ORPHAN_AGE_HOURS } = require("../core/cleanup.js");
const { deps, settings } = require("../core/runtime.js");
const { setTempToken } = require("../core/settings.js");
const { formatBytes, formatTime } = require("../utils/format.js");
const logger = require("../utils/logger.js");

const KIND_LABEL = { histories: "Histórico de edição", clipboard: "Área de transferência do Photoshop" };

let scan = null; // { folderName, files:[classified], summary }
let checked = {}; // name -> bool

function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }

function confirmCard(box, title, lines, yesLabel, onYes) {
  clear(box);
  const c = card(title);
  lines.forEach((t) => c.appendChild(el("div", t.warn ? "warn" : null, t.text || t)));
  const yes = el("button", "", yesLabel);
  const no = el("button", "", "Cancelar");
  yes.addEventListener("click", () => { clear(box); safe("limpeza", onYes); });
  no.addEventListener("click", () => clear(box));
  c.appendChild(el("div", null, " "));
  c.appendChild(yes);
  c.appendChild(no);
  box.appendChild(c);
}

async function scanFolder(folder) {
  const raw = await deps.fs.listMatchingFiles(folder, (n) => SCRATCH_NAME_RE.test(n));
  const now = Date.now();
  const files = raw.map((r) => classifyTempFile(r, now)).filter(Boolean);
  scan = { folderName: folder.name || folder.nativePath || "pasta escolhida", files, summary: summarize(files) };
  checked = {};
}

function render() {
  const root = el("div");
  root.appendChild(el("h2", null, "Limpeza"));
  root.appendChild(el("div", "muted", "Três coisas diferentes: limpar memória do Photoshop, caches (não acessíveis pelo plugin) e arquivos de rascunho. Nada é feito sem confirmação."));

  const memBox = el("div");
  const memConfirm = el("div");
  const memResult = el("div");
  const fileBox = el("div");
  const fileConfirm = el("div");
  const fileResult = el("div");
  [memBox, memConfirm, memResult, fileBox, fileConfirm, fileResult].forEach((n) => root.appendChild(n));

  // ---- 1. Memória do Photoshop (aciona Editar > Descartar do próprio Photoshop) ----
  const mc = card("1. Memória do Photoshop (não apaga arquivos)");
  mc.appendChild(el("div", "muted", "Aciona o menu Editar > Descartar do Photoshop. O plugin só informa sucesso se o efeito for comprovado."));
  const sel = { histories: false, clipboard: false };
  Object.keys(KIND_LABEL).forEach((k) => {
    const lab = el("label", null, " " + KIND_LABEL[k]);
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.addEventListener("change", () => { sel[k] = cb.checked; });
    lab.insertBefore(cb, lab.firstChild);
    mc.appendChild(lab);
    if (k === "histories") mc.appendChild(el("div", "warn", "Atenção: remove os estados de edição de TODOS os documentos abertos. Não dá para desfazer depois."));
  });
  const mbtn = el("button", "", "Limpar selecionados…");
  mbtn.addEventListener("click", () => {
    const kinds = Object.keys(sel).filter((k) => sel[k]);
    clear(memResult);
    if (!kinds.length) { memResult.appendChild(el("div", "warn", "Marque pelo menos um item.")); return; }
    const lines = kinds.map((k) => KIND_LABEL[k]);
    if (sel.histories) lines.push({ warn: true, text: "O histórico removido NÃO poderá ser recuperado (inclui o Desfazer)." });
    confirmCard(memConfirm, "Limpar memória do Photoshop?", lines, "Confirmar e limpar", async () => {
      const out = await purgeMemory(kinds, deps);
      const rc = card("Resultado da limpeza de memória");
      out.forEach((o) => {
        let t = KIND_LABEL[o.kind] + ": " + (o.ok ? "executado" : "falhou — " + o.error);
        if (o.ok && o.kind === "histories") {
          t += o.before !== null && o.after !== null ? " (estados de histórico: " + o.before + " → " + o.after + ")" : " (contagem de estados indisponível)";
        }
        if (o.ok && o.note) t = KIND_LABEL[o.kind] + ": " + o.note;
        if (o.ok && o.kind === "clipboard") t += " (sem como medir o efeito; confira tentando colar)";
        rc.appendChild(el("div", o.ok ? "ok" : "warn", t));
        logger.info("Limpeza " + o.kind + ": " + (o.ok ? "ok" : o.error));
      });
      rc.appendChild(el("div", "muted", "A quantidade de RAM liberada não é medida: ela é controlada pelo Photoshop e pelo Windows."));
      clear(memResult);
      memResult.appendChild(rc);
    });
  });
  mc.appendChild(el("div", null, " "));
  mc.appendChild(mbtn);
  memBox.appendChild(mc);

  // ---- 2. Arquivos de rascunho ----
  function drawFiles() {
    clear(fileBox);
    const c = card("2. Arquivos de rascunho (Photoshop Temp…)");
    c.appendChild(el("div", "muted", "Escolha a pasta onde o Photoshop grava o rascunho: normalmente a pasta Temp do Windows (%TEMP%) ou a raiz do disco de rascunho definido em Preferências > Desempenho. O plugin só olha arquivos chamados \"Photoshop Temp<números>\"."));
    c.appendChild(el("div", "muted", "Só são liberados para exclusão os arquivos sem modificação há " + MIN_ORPHAN_AGE_HOURS + " h ou mais. Fechar o Photoshop antes é o mais seguro."));
    const pick = el("button", "", scan ? "Escolher outra pasta" : "Escolher pasta e analisar");
    pick.addEventListener("click", () => safe("escolher pasta", async () => {
      const folder = await deps.fs.pickFolder();
      if (!folder) return;
      await scanFolder(folder);
      try {
        const st = await settings.load();
        const tok = await deps.fs.tokenFor(folder);
        if (tok) await settings.save(setTempToken(st, tok));
      } catch (e) { logger.warn("Não foi possível guardar a pasta: " + (e && e.message)); }
      clear(fileResult);
      drawFiles();
    }));
    c.appendChild(el("div", null, " "));
    c.appendChild(pick);
    const rescan = el("button", "", "Reanalisar pasta lembrada");
    rescan.addEventListener("click", () => safe("reanalisar", async () => {
      const st = await settings.load();
      const folder = await deps.fs.folderFromToken(st.tempToken);
      if (!folder) { clear(fileResult); fileResult.appendChild(el("div", "warn", "Nenhuma pasta lembrada (ou o acesso expirou). Escolha a pasta novamente.")); return; }
      await scanFolder(folder);
      drawFiles();
    }));
    c.appendChild(rescan);

    if (scan) {
      c.appendChild(el("div", null, " "));
      c.appendChild(row("Pasta", scan.folderName));
      c.appendChild(row("Arquivos de rascunho", String(scan.summary.count)));
      c.appendChild(row("Espaço potencialmente recuperável", formatBytes(scan.summary.deletableBytes)));
      if (!scan.files.length) c.appendChild(el("div", "muted", "Nenhum arquivo de rascunho encontrado nesta pasta."));
      scan.files.forEach((f) => {
        const line = el("div");
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = !!checked[f.name];
        if (!f.deletable) cb.setAttribute("disabled", "disabled");
        cb.addEventListener("change", () => { checked[f.name] = cb.checked; });
        line.appendChild(cb);
        line.appendChild(el("span", f.deletable ? "" : "muted", " " + f.name + " — " + formatBytes(f.size) + " — " + (f.mtimeMs ? formatTime(new Date(f.mtimeMs).toISOString()) : "data desconhecida")));
        line.appendChild(el("div", f.deletable ? "warn" : "muted", f.status));
        c.appendChild(line);
      });
      if (scan.summary.deletableCount) {
        const del = el("button", "", "Excluir selecionados…");
        del.addEventListener("click", () => {
          clear(fileResult);
          const chosen = scan.files.filter((f) => f.deletable && checked[f.name]);
          if (!chosen.length) { fileResult.appendChild(el("div", "warn", "Marque pelo menos um arquivo.")); return; }
          const total = chosen.reduce((s, f) => s + (f.size || 0), 0);
          const lines = chosen.map((f) => f.name + " (" + formatBytes(f.size) + ")");
          lines.push({ warn: true, text: "Total: " + formatBytes(total) + ". A exclusão é permanente (não vai para a Lixeira)." });
          lines.push({ warn: true, text: "Se algum arquivo estiver em uso por um documento aberto, apagá-lo pode corromper o trabalho. Confirme que o Photoshop está fechado ou que são sobras de uma sessão anterior." });
          confirmCard(fileConfirm, "Excluir " + chosen.length + " arquivo(s)?", lines, "Confirmar e excluir", async () => {
            const res = await deleteTempFiles(chosen, deps, Date.now());
            const rc = card("Resultado da exclusão");
            res.results.forEach((r) => rc.appendChild(el("div", r.ok ? "ok" : "warn", r.name + ": " + (r.ok ? "excluído (" + formatBytes(r.bytes) + ")" : "não excluído — " + r.error))));
            rc.appendChild(el("div", null, "Espaço liberado: " + formatBytes(res.freedBytes) + " (" + res.okCount + " de " + res.results.length + ")."));
            logger.info("Exclusão de rascunhos: " + res.okCount + "/" + res.results.length + ", " + formatBytes(res.freedBytes));
            clear(fileResult);
            fileResult.appendChild(rc);
            const st = await settings.load();
            const folder = await deps.fs.folderFromToken(st.tempToken);
            if (folder) await scanFolder(folder);
            drawFiles();
          });
        });
        c.appendChild(el("div", null, " "));
        c.appendChild(del);
      }
    }
    fileBox.appendChild(c);
  }
  drawFiles();

  // ---- 3. Caches ----
  const cc = card("3. Caches do Photoshop");
  cc.appendChild(el("div", "muted", "Não disponível: o UXP não expõe o cache de imagem nem o de arquivos do Photoshop. Os níveis de cache podem ser ajustados na aba Otimização."));
  root.appendChild(cc);
  return root;
}

module.exports = { render };
