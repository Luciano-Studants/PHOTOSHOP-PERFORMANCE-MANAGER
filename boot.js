// Inicializacao de diagnostico: NAO usa nenhum modulo do projeto antes de escrever no painel.
// Se algo falhar ao carregar src/main.js, o erro aparece escrito no proprio painel.
(function () {
  var view = document.getElementById("view");
  var BOOT_VERSION = "0.2.1";

  function write(lines) {
    if (!view) return;
    view.textContent = "";
    for (var i = 0; i < lines.length; i++) {
      var d = document.createElement("div");
      d.textContent = lines[i];
      view.appendChild(d);
    }
  }

  write(["PPM " + BOOT_VERSION + " - carregando..."]);

  try {
    window.addEventListener("error", function (e) {
      write(["PPM - erro nao tratado:", String(e && (e.message || e.error))]);
    });
  } catch (e0) { /* ignorar */ }

  try {
    require("./src/main.js");
    // Se main.js rodou sem erro, ele mesmo substitui este texto pela interface.
  } catch (err) {
    var msg = err && err.message ? err.message : String(err);
    var stack = err && err.stack ? String(err.stack).split("\n").slice(0, 6) : [];
    write(["PPM " + BOOT_VERSION + " - FALHA ao iniciar:", msg].concat(stack));
  }
})();
