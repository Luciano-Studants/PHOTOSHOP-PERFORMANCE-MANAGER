"use strict";

const { el, card, row } = require("./ui.js");
const { safe } = require("../utils/error-handler.js");
const { INTERVALS, computeMemory, trackMinFree } = require("../core/monitor.js");
const { settings } = require("../core/runtime.js");
const { setMonitorInterval } = require("../core/settings.js");
const { getSystemInfo } = require("../services/system-service.js");
const { formatBytes, formatTime } = require("../utils/format.js");
const { diskWarnings } = require("../core/hostinfo.js");
const helper = require("../services/helper-service.js");
const logger = require("../utils/logger.js");

let timer = null; // unico timer possivel; sempre encerrado por dispose()
let collecting = false; // evita duas coletas ao mesmo tempo
let minFree = null; // menor RAM livre vista desde que o plugin foi carregado

function pad(n) { return n < 10 ? "0" + n : String(n); }
function clock(d) { return pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds()); }
function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }

function stopTimer() {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
    logger.info("Monitor: atualização automática encerrada.");
  }
}

function label(sec) { return sec === 0 ? "Manual" : sec + " s"; }

function bar(pct, low) {
  const outer = el("div");
  outer.style.height = "10px";
  outer.style.border = "1px solid #666666";
  outer.style.borderRadius = "2px";
  const inner = el("div");
  inner.style.height = "10px";
  inner.style.width = Math.max(0, Math.min(100, pct)) + "%";
  inner.style.backgroundColor = low ? "#e6b450" : "#4a90e2";
  outer.appendChild(inner);
  return outer;
}

function render() {
  stopTimer();
  const root = el("div");
  root.appendChild(el("h2", null, "Monitoramento"));

  const memBox = el("div");
  const ctlBox = el("div");
  root.appendChild(memBox);
  root.appendChild(ctlBox);

  const sys0 = getSystemInfo();
  const hw = card("Computador");
  if (sys0.available) {
    hw.appendChild(row("Núcleos lógicos", sys0.cpuLogicalCores === null ? "indisponível" : String(sys0.cpuLogicalCores)));
  } else {
    hw.appendChild(el("div", "warn", "O módulo de sistema não está acessível."));
  }
  root.appendChild(hw);

  // ---- Dados do Windows (componente auxiliar, Fase 8) ----
  const winBox = el("div");
  root.appendChild(winBox);

  function drawWindows(res, note) {
    clear(winBox);
    const c = card("Dados do Windows (componente auxiliar)");
    c.appendChild(el("div", "muted", "O UXP não lê GPU, discos, CPU nem a RAM do Photoshop. Para isso o plugin cria dois scripts de leitura (ppm-coletar.bat e ppm-coletar.ps1) na pasta de dados dele e executa o .bat quando você pedir. O Windows/Photoshop vai pedir permissão. O script só lê: não apaga nem altera nada e não usa a internet."));
    if (note) c.appendChild(el("div", "warn", note));
    if (res && res.ok) {
      const r = res.report;
      c.appendChild(el("div", null, " "));
      c.appendChild(row("Coletado em", formatTime(r.collectedAt), r.stale ? "warn" : "ok"));
      if (r.stale) c.appendChild(el("div", "warn", "Dados antigos (" + Math.round(r.ageSec / 60) + " min). Colete de novo para valores atuais."));
      if (r.photoshop) {
        if (r.photoshop.running) {
          c.appendChild(row("RAM do Photoshop (em uso)", r.photoshop.workingSetBytes === null ? "indisponível" : formatBytes(r.photoshop.workingSetBytes)));
          if (r.photoshop.privateBytes !== null) c.appendChild(row("Memória privada do Photoshop", formatBytes(r.photoshop.privateBytes)));
        } else {
          c.appendChild(row("Photoshop", "não encontrado em execução", "warn"));
        }
      }
      c.appendChild(row("CPU (carga no momento da coleta)", r.cpuLoad === null ? "indisponível" : r.cpuLoad + "%"));
      if (!r.gpus.length) c.appendChild(row("Placa de vídeo", "indisponível", "warn"));
      r.gpus.forEach((g) => {
        c.appendChild(row("Placa de vídeo", g.name));
        if (g.adapterRamBytes !== null) c.appendChild(el("div", "muted", "Memória de vídeo informada: " + formatBytes(g.adapterRamBytes) + " (o Windows limita este campo a 4 GB)."));
      });
      if (!r.disks.length) c.appendChild(row("Discos", "indisponível", "warn"));
      r.disks.forEach((d) => c.appendChild(row("Disco " + d.drive, formatBytes(d.freeBytes) + " livres de " + formatBytes(d.sizeBytes) + " (" + d.freePct + "%)")));
      diskWarnings(r.disks).forEach((w) => c.appendChild(el("div", "warn", w)));
      r.errors.forEach((e) => c.appendChild(el("div", "warn", "Falha parcial na coleta — " + e)));
    } else if (res && !res.missing) {
      c.appendChild(el("div", "warn", "Não foi possível obter os dados: " + res.error));
    } else {
      c.appendChild(el("div", "muted", "Nenhuma coleta feita ainda."));
    }
    if (res && res.scriptsPath) c.appendChild(el("div", "muted", "Scripts em: " + res.scriptsPath));
    const btn = el("button", "", "Coletar dados do Windows");
    if (collecting) btn.setAttribute("disabled", "disabled");
    btn.addEventListener("click", () => safe("coletar dados do Windows", async () => {
      if (collecting) return;
      collecting = true;
      try {
        drawWindows(res, "Coletando… confirme a janela de permissão, se aparecer.");
        const out = await helper.collect(20000);
        logger.info("Coletor do Windows: " + (out.ok ? "ok" : out.error));
        collecting = false;
        drawWindows(out, null);
      } finally {
        collecting = false;
      }
    }));
    c.appendChild(el("div", null, " "));
    c.appendChild(btn);
    winBox.appendChild(c);
  }
  drawWindows(null, null);
  safe("ler último relatório", async () => {
    const last = await helper.readLastReport();
    if (last.ok) drawWindows(last, null);
  });

  function update() {
    clear(memBox);
    const sys = getSystemInfo();
    const c = card("Memória do sistema");
    const m = sys.available ? computeMemory(sys.totalMem, sys.freeMem) : null;
    if (!m) {
      c.appendChild(el("div", "warn", "Não foi possível ler a memória do sistema."));
    } else {
      minFree = trackMinFree(minFree, m.free);
      c.appendChild(row("RAM total", formatBytes(m.total)));
      c.appendChild(row("Em uso (sistema)", formatBytes(m.used) + " (" + m.usedPct + "%)"));
      c.appendChild(row("Disponível", formatBytes(m.free) + " (" + m.freePct + "%)", m.low ? "warn" : "ok"));
      c.appendChild(bar(m.usedPct, m.low));
      if (m.low) c.appendChild(el("div", "warn", "Pouca RAM livre: o Photoshop tende a usar mais o disco de rascunho e ficar lento."));
      c.appendChild(row("Menor disponível visto", formatBytes(minFree)));
      c.appendChild(el("div", "muted", "Menor valor desde que o plugin foi carregado."));
    }
    c.appendChild(el("div", "muted", "Atualizado às " + clock(new Date())));
    memBox.appendChild(c);
  }

  function startTimer(sec) {
    stopTimer();
    if (sec > 0) {
      timer = setInterval(() => {
        // Se o painel saiu do DOM por algum motivo, nao deixa o timer vivo.
        if (!root.isConnected && root.isConnected !== undefined) { stopTimer(); return; }
        safe("atualizar monitor", update);
      }, sec * 1000);
      logger.info("Monitor: atualização automática a cada " + sec + " s.");
    }
  }

  function drawControls(current) {
    clear(ctlBox);
    const c = card("Atualização");
    const refresh = el("button", "", "Atualizar agora");
    refresh.addEventListener("click", () => safe("atualizar monitor", update));
    c.appendChild(refresh);
    c.appendChild(el("div", null, " "));
    c.appendChild(el("div", "muted", "Atualização automática (desligada por padrão; para ao sair desta aba ou ocultar o painel):"));
    const bar2 = el("div", "nav");
    INTERVALS.forEach((sec) => {
      const b = el("button", sec === current ? "active" : "", label(sec));
      b.addEventListener("click", () => safe("alterar intervalo", async () => {
        startTimer(sec);
        drawControls(sec);
        try {
          const st = await settings.load();
          await settings.save(setMonitorInterval(st, sec));
        } catch (e) {
          logger.warn("Não foi possível guardar o intervalo: " + (e && e.message));
        }
      }));
      bar2.appendChild(b);
    });
    c.appendChild(bar2);
    ctlBox.appendChild(c);
  }

  update();
  drawControls(0);
  safe("carregar intervalo salvo", async () => {
    const st = await settings.load();
    const sec = st.monitorInterval || 0;
    if (sec > 0 && root.isConnected !== false) {
      startTimer(sec);
      drawControls(sec);
    }
  });
  return root;
}

module.exports = { render, dispose: stopTimer };
