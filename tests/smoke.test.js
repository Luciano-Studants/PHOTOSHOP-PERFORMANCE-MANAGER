"use strict";
// Teste de fumaca (Fase 9): renderiza todas as abas com um DOM e um Photoshop/UXP simulados, clica em TODOS os
// botoes (duas rodadas, para alcancar cartoes de confirmacao) e verifica que nada lanca erro, nada fica pendente
// e nenhum timer sobrevive ao encerramento do painel. Nao substitui o teste no Photoshop real.

const assert = require("assert");
const Module = require("module");
const GB = 1073741824;

// ---------- DOM minimo ----------
function mkNode(tag) {
  const n = {
    tag, className: "", textContent: "", children: [], handlers: {}, style: {}, attrs: {}, isConnected: true,
    appendChild(c) { this.children.push(c); c.parent = this; return c; },
    insertBefore(c, ref) { const i = this.children.indexOf(ref); c.parent = this; if (i < 0) this.children.push(c); else this.children.splice(i, 0, c); return c; },
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); return c; },
    get firstChild() { return this.children[0] || null; },
    addEventListener(ev, fn) { (this.handlers[ev] = this.handlers[ev] || []).push(fn); },
    setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; },
    scrollIntoView() {}
  };
  return n;
}
global.document = { createElement: mkNode, getElementById: () => mkNode("div") };

// ---------- timers contados ----------
const realSI = global.setInterval, realCI = global.clearInterval;
const live = new Set();
global.setInterval = (fn, ms) => { const id = realSI(fn, ms); live.add(id); return id; };
global.clearInterval = (id) => { live.delete(id); realCI(id); };

// ---------- UXP / Photoshop simulados ----------
const files = {};
function mkEntry(name) {
  return {
    name, isFile: true, nativePath: "C:\\fake\\" + name,
    async read() { return files[name]; }, async write(t) { files[name] = t; },
    async delete() { delete files[name]; return 0; }
  };
}
const folder = {
  name: "PluginData", nativePath: "C:\\fake", isFolder: true,
  async getEntry(n) { if (!(n in files)) throw new Error("nao existe"); return mkEntry(n); },
  async createFile(n) { files[n] = ""; return mkEntry(n); },
  async getEntries() { return Object.keys(files).map(mkEntry); }
};
const report = { schema: 1, collectedAt: new Date().toISOString(), errors: [], gpus: [{ name: "GPU X", driverVersion: "1", adapterRamBytes: GB }], disks: [{ drive: "C:", sizeBytes: 200 * GB, freeBytes: 8 * GB }], cpu: { loadPercent: 20 }, photoshop: { running: true, workingSetBytes: 2 * GB, privateBytes: 3 * GB } };
const prefs = { performance: { maxRAMuse: 80, imageCacheLevels: 5 }, history: { numberOfHistoryStates: 20 } };
const doc = { name: "a.psd", width: 2000, height: 1500, resolution: 72, mode: "RGBColorMode", bitsPerChannel: "bitDepth8", layers: [{}, {}], historyStates: { length: 6 } };
const uxpMock = {
  host: { name: "Photoshop", version: "24.7.1" }, versions: { uxp: "7.1.0", plugin: "0.8.0" },
  storage: { localFileSystem: { getDataFolder: async () => folder, getFolder: async () => null, createPersistentToken: async () => "t", getEntryForPersistentToken: async () => null } },
  shell: { openPath: async () => { files["sistema.json"] = JSON.stringify(report); return ""; } },
  entrypoints: { setup() {} }
};
const psMock = {
  app: { version: "24.7.1", documents: [doc], preferences: prefs },
  core: {
    executeAsModal: async (fn) => fn(),
    getMenuCommandState: async () => true,
    performMenuCommand: async () => { doc.historyStates.length = 1; }
  },
  action: {
    batchPlay: async (cmds) => {
      if (cmds[0]._obj === "get") return [{ menuBarInfo: { submenu: [{ title: "&Editar", submenu: [{ title: "Descartar", submenu: [{ title: "Área de transferência", command: 11 }, { title: "Históricos", command: 12 }] }] }] } }];
      return [{}];
    }
  }
};
const origLoad = Module._load;
Module._load = function (req, parent, isMain) {
  if (req === "uxp") return uxpMock;
  if (req === "photoshop") return psMock;
  return origLoad.apply(this, arguments);
};

const rejections = [];
process.on("unhandledRejection", (e) => rejections.push(e));
const tick = (ms) => new Promise((r) => setTimeout(r, ms));

function walk(node, out) {
  out = out || [];
  if (node.handlers && node.handlers.click && !node.attrs.disabled) out.push(node);
  (node.children || []).forEach((c) => walk(c, out));
  return out;
}

(async () => {
  const logger = require("../src/utils/logger.js");
  const panels = {
    dashboard: require("../src/components/dashboard.js"),
    diagnostics: require("../src/components/diagnostics-panel.js"),
    optimization: require("../src/components/optimization-panel.js"),
    cleanup: require("../src/components/cleanup-panel.js"),
    monitor: require("../src/components/monitor-panel.js"),
    settings: require("../src/components/settings-panel.js")
  };
  let failures = 0;
  for (const name of Object.keys(panels)) {
    const p = panels[name];
    let root;
    try {
      root = p.render();
      await tick(80);
      for (let round = 0; round < 3; round++) {
        const buttons = walk(root);
        for (const b of buttons) {
          for (const h of b.handlers.click) { try { await h({}); } catch (e) { throw new Error("clique lancou: " + e.message); } }
          await tick(30);
        }
      }
      if (typeof p.dispose === "function") p.dispose();
      console.log("OK   - aba " + name + ": renderiza e todos os botoes respondem sem erro");
    } catch (e) {
      console.log("FALHA - aba " + name + ": " + e.message); failures++;
    }
  }

  // ---------- Cenarios dirigidos (fluxos com confirmacao) ----------
  function findAll(node, pred, out) {
    out = out || [];
    if (pred(node)) out.push(node);
    (node.children || []).forEach((c) => findAll(c, pred, out));
    return out;
  }
  const textOf = (n) => n.textContent + (n.children || []).map(textOf).join("");
  const btn = (root, label) => findAll(root, (n) => n.tag === "button" && !n.attrs.disabled && textOf(n).indexOf(label) !== -1)[0];
  async function click(root, label) {
    const b = btn(root, label);
    if (!b) throw new Error("botao nao encontrado: " + label);
    for (const h of b.handlers.click) await h({});
    await tick(60);
  }
  async function check(root, labelPart, value) {
    const lab = findAll(root, (n) => n.tag === "label" && textOf(n).indexOf(labelPart) !== -1)[0];
    if (!lab) throw new Error("checkbox nao encontrado: " + labelPart);
    const cb = findAll(lab, (n) => n.tag === "input")[0];
    cb.checked = value;
    for (const h of cb.handlers.change || []) await h({});
  }
  async function scenario(name, fn) {
    try { await fn(); console.log("OK   - cenario: " + name); } catch (e) { console.log("FALHA - cenario " + name + ": " + e.message); failures++; }
  }
  
  await scenario("otimizacao rapida completa (perfil + historico + area de transferencia)", async () => {
    const root = panels.dashboard.render();
    await tick(60);
    await click(root, "Analisar");
    await check(root, "histórico", true);
    await check(root, "área de transferência", true);
    await click(root, "Executar selecionadas");
    await click(root, "Confirmar e executar");
    const txt = textOf(root);
    assert.ok(/Relatório/.test(txt), "sem relatorio");
    assert.ok(/Aplicar perfil Equilibrado: feito/.test(txt), "perfil nao aplicado: " + txt.slice(-600));
    assert.strictEqual(prefs.performance.maxRAMuse, 65);
    assert.ok(/Limpar histórico de edição: feito/.test(txt), "historico: " + txt.slice(-600));
    assert.ok(/Limpar área de transferência do Photoshop: feito/.test(txt));
  });
  await scenario("restaurar valores anteriores volta a 80/5/20", async () => {
    const root = panels.optimization.render();
    await tick(100);
    await click(root, "Restaurar valores anteriores");
    await click(root, "Confirmar e aplicar");
    assert.strictEqual(prefs.performance.maxRAMuse, 80);
    assert.strictEqual(prefs.performance.imageCacheLevels, 5);
    assert.strictEqual(prefs.history.numberOfHistoryStates, 20);
  });
  await scenario("aba Otimizacao: escolher perfil, aplicar com confirmacao", async () => {
    const root = panels.optimization.render();
    await tick(100);
    await click(root, "Econômico");
    await click(root, "Aplicar perfil");
    await click(root, "Confirmar e aplicar");
    assert.strictEqual(prefs.performance.maxRAMuse, 55);
  });
  await scenario("cancelar nao altera nada", async () => {
    const before = prefs.performance.maxRAMuse;
    const root = panels.optimization.render();
    await tick(100);
    await click(root, "Desempenho");
    await click(root, "Aplicar perfil");
    await click(root, "Cancelar");
    assert.strictEqual(prefs.performance.maxRAMuse, before);
  });
  await scenario("aba Limpeza: historico com confirmacao", async () => {
    doc.historyStates.length = 9;
    const root = panels.cleanup.render();
    await check(root, "Histórico de edição", true);
    await click(root, "Limpar selecionados");
    await click(root, "Confirmar e limpar");
    assert.ok(/estados de histórico: 9 → 1/.test(textOf(root)), textOf(root).slice(0, 400));
  });
  const errs = logger.getEntries().filter((e) => e.level === "error");
  if (errs.length) { console.log("FALHA - erros registrados: " + errs.map((e) => e.message).join(" | ")); failures++; } else console.log("OK   - nenhum erro registrado no log interno");
  if (rejections.length) { console.log("FALHA - promessas rejeitadas sem tratamento: " + rejections.map((e) => e && e.message).join(" | ")); failures++; } else console.log("OK   - nenhuma promessa rejeitada sem tratamento");
  if (live.size) { console.log("FALHA - timers ainda ativos apos dispose: " + live.size); failures++; } else console.log("OK   - nenhum timer ativo apos encerrar o painel");
  if (logger.getEntries().length > logger.MAX_ENTRIES) { console.log("FALHA - log passou do limite"); failures++; } else console.log("OK   - log interno respeitou o limite");
  if (failures) { console.log(failures + " falha(s)."); process.exit(1); }
  console.log("Todos os testes passaram.");
  process.exit(0);
})();
