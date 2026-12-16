"use strict";

const { el, card, row } = require("./ui.js");
const { safe } = require("../utils/error-handler.js");
const { INTERVALS, computeMemory, trackMinFree } = require("../core/monitor.js");
const { settings } = require("../core/runtime.js");
const { setMonitorInterval } = require("../core/settings.js");
const { getSystemInfo } = require("../services/system-service.js");
const { formatBytes } = require("../utils/format.js");
const logger = require("../utils/logger.js");

let timer = null; // unico timer possivel; sempre encerrado por dispose()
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

  const na = card("Não disponível pelo UXP (Fase 8)");
  ["RAM usada pelo Photoshop", "Uso de CPU em tempo real", "Espaço livre em disco"].forEach((t) => na.appendChild(el("div", "muted", "• " + t)));
  na.appendChild(el("div", "muted", "A RAM \"usada\" abaixo é do sistema inteiro (total − livre), não só do Photoshop."));
  root.appendChild(na);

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
